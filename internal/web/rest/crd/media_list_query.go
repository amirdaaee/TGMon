package crd

import (
	"fmt"
	"net/url"
	"strconv"
	"strings"

	"github.com/ajclopez/mgs/v2"
	"github.com/amirdaaee/TGMon/internal/repository"
)

const (
	mediaListPageSize    = 12
	mediaMetaAliasPrefix = "meta."
)

var mediaFieldAliases = map[string]string{
	"score":        "meta.Score",
	"likes":        "meta.Likes",
	"isFavorite":   "meta.IsFavorite",
	"playCount":    "meta.PlayCount",
	"lastPlayedAt": "meta.LastPlayedAt",
	"mime":         "Meta.MimeType",
	"fileName":     "Meta.FileName",
	"uname":        "UName",
	"createdAt":    "created_at",
}

var mediaAllowedPaths = map[string]struct{}{
	"meta.Score":        {},
	"meta.Likes":        {},
	"meta.IsFavorite":   {},
	"meta.PlayCount":    {},
	"meta.LastPlayedAt": {},
	"Meta.MimeType":     {},
	"Meta.FileName":     {},
	"UName":             {},
	"created_at":        {},
}

var mediaListCasters = map[string]mgs.CastType{
	"meta.Score":        mgs.NUMBER,
	"meta.Likes":        mgs.NUMBER,
	"meta.PlayCount":    mgs.NUMBER,
	"meta.IsFavorite":   mgs.BOOLEAN,
	"meta.LastPlayedAt": mgs.DATE,
	"Meta.MimeType":     mgs.STRING,
	"Meta.FileName":     mgs.STRING,
	"UName":             mgs.STRING,
}

type mediaTypeConverter struct{}

func (mediaTypeConverter) Convert(string) (any, error) {
	return nil, fmt.Errorf("no conversion")
}

// parseMediaListQuery rewrites allowlisted aliases, parses with mgs, and validates paths.
func parseMediaListQuery(rawQuery string) (repository.MediaListQuery, error) {
	rewritten, err := rewriteMediaListQuery(rawQuery)
	if err != nil {
		return repository.MediaListQuery{}, err
	}

	opts := mgs.FindOption().
		SetDefaultLimit(mediaListPageSize).
		SetMaxLimit(mediaListPageSize).
		SetCaster(mediaListCasters)

	qh := mgs.NewQueryHandler(mediaTypeConverter{})
	parsed, err := qh.MongoGoSearch(rewritten, opts)
	if err != nil {
		return repository.MediaListQuery{}, fmt.Errorf("invalid media list query: %w", err)
	}

	if err := validateMediaListPaths(parsed.Filter, parsed.Sort); err != nil {
		return repository.MediaListQuery{}, err
	}

	limit := parsed.Limit
	if limit <= 0 {
		limit = mediaListPageSize
	}
	sort := any(parsed.Sort)
	if len(parsed.Sort) == 0 {
		sort = map[string]int{"created_at": -1}
	}

	filter := any(parsed.Filter)
	if len(parsed.Filter) == 0 {
		filter = nil
	}

	return repository.MediaListQuery{
		Filter:    filter,
		Sort:      sort,
		Skip:      parsed.Skip,
		Limit:     limit,
		NeedsMeta: usesMetaPath(parsed.Filter, parsed.Sort),
	}, nil
}

func rewriteMediaListQuery(rawQuery string) (string, error) {
	if strings.TrimSpace(rawQuery) == "" {
		return fmt.Sprintf("skip=0&limit=%d", mediaListPageSize), nil
	}

	decoded, err := url.QueryUnescape(strings.ReplaceAll(rawQuery, "+", "%2B"))
	if err != nil {
		return "", fmt.Errorf("invalid query encoding: %w", err)
	}

	parts := strings.Split(decoded, "&")
	out := make([]string, 0, len(parts)+2)
	page := 0

	for _, part := range parts {
		part = strings.TrimSpace(part)
		if part == "" {
			continue
		}
		prefix, key, op, val, ok := splitCondition(part)
		if !ok {
			return "", fmt.Errorf("invalid query condition %q", part)
		}
		switch key {
		case "page":
			n, err := strconv.Atoi(val)
			if err != nil || n < 0 || op != "=" {
				return "", fmt.Errorf("invalid page %q", val)
			}
			page = n
			continue
		case "skip", "limit", "fields":
			continue
		case "sort":
			out = append(out, "sort="+rewriteSortValue(val))
			continue
		case "filter":
			out = append(out, "filter="+rewriteFilterExpression(val))
			continue
		case "seen":
			seenCond, err := expandSeenCondition(op, val)
			if err != nil {
				return "", err
			}
			out = append(out, seenCond)
			continue
		default:
			alias, known := mediaFieldAliases[key]
			if !known {
				return "", fmt.Errorf("unknown filter field %q", key)
			}
			out = append(out, prefix+alias+op+val)
		}
	}

	out = append(out,
		fmt.Sprintf("skip=%d", page*mediaListPageSize),
		fmt.Sprintf("limit=%d", mediaListPageSize),
	)
	return strings.Join(out, "&"), nil
}

func splitCondition(condition string) (prefix, key, op, val string, ok bool) {
	pattern := mgs.GetOperatorPattern()
	match := pattern.FindStringSubmatch(condition)
	if match == nil {
		return "", "", "", "", false
	}
	return match[pattern.SubexpIndex("Prefix")],
		strings.TrimSpace(match[pattern.SubexpIndex("Key")]),
		match[pattern.SubexpIndex("Operator")],
		match[pattern.SubexpIndex("Value")],
		true
}

func expandSeenCondition(op, val string) (string, error) {
	if op != "=" {
		return "", fmt.Errorf("seen only supports equality (seen=true|false)")
	}
	b, err := strconv.ParseBool(val)
	if err != nil {
		return "", fmt.Errorf("invalid seen value %q", val)
	}
	if b {
		return "meta.PlayCount>0", nil
	}
	return "meta.PlayCount=0", nil
}

func rewriteSortValue(value string) string {
	parts := strings.Split(value, ",")
	for i, p := range parts {
		p = strings.TrimSpace(p)
		prefix := ""
		field := p
		if strings.HasPrefix(p, "+") || strings.HasPrefix(p, "-") {
			prefix = p[:1]
			field = p[1:]
		}
		if alias, ok := mediaFieldAliases[field]; ok {
			field = alias
		}
		parts[i] = prefix + field
	}
	return strings.Join(parts, ",")
}

func rewriteFilterExpression(expr string) string {
	keys := make([]string, 0, len(mediaFieldAliases)+1)
	keys = append(keys, "seen")
	for k := range mediaFieldAliases {
		keys = append(keys, k)
	}
	for i := 0; i < len(keys); i++ {
		for j := i + 1; j < len(keys); j++ {
			if len(keys[j]) > len(keys[i]) {
				keys[i], keys[j] = keys[j], keys[i]
			}
		}
	}
	out := expr
	for _, alias := range keys {
		if alias == "seen" {
			out = strings.ReplaceAll(out, "seen=true", "meta.PlayCount>0")
			out = strings.ReplaceAll(out, "seen=false", "meta.PlayCount=0")
			continue
		}
		out = replaceFilterField(out, alias, mediaFieldAliases[alias])
	}
	return out
}

func replaceFilterField(expr, from, to string) string {
	replacer := strings.NewReplacer(
		from+">=", to+">=",
		from+"<=", to+"<=",
		from+"!=", to+"!=",
		from+"=", to+"=",
		from+">", to+">",
		from+"<", to+"<",
	)
	return replacer.Replace(expr)
}

func validateMediaListPaths(filter any, sort map[string]int) error {
	keys := make([]string, 0)
	collectFilterKeys(filter, &keys)
	for _, k := range keys {
		if _, ok := mediaAllowedPaths[k]; !ok {
			return fmt.Errorf("unknown filter field %q", k)
		}
	}
	for k := range sort {
		if _, ok := mediaAllowedPaths[k]; !ok {
			return fmt.Errorf("unknown sort field %q", k)
		}
	}
	return nil
}

func collectFilterKeys(v any, keys *[]string) {
	switch x := v.(type) {
	case map[string][]any:
		for k, vals := range x {
			if strings.HasPrefix(k, "$") {
				for _, item := range vals {
					collectFilterKeys(item, keys)
				}
				continue
			}
			*keys = append(*keys, k)
			for _, item := range vals {
				collectFilterKeys(item, keys)
			}
		}
	case map[string]any:
		for k, val := range x {
			if strings.HasPrefix(k, "$") {
				collectFilterKeys(val, keys)
				continue
			}
			*keys = append(*keys, k)
			collectFilterKeys(val, keys)
		}
	case []any:
		for _, item := range x {
			collectFilterKeys(item, keys)
		}
	}
}

func usesMetaPath(filter any, sort map[string]int) bool {
	keys := make([]string, 0)
	collectFilterKeys(filter, &keys)
	for _, k := range keys {
		if strings.HasPrefix(k, mediaMetaAliasPrefix) {
			return true
		}
	}
	for k := range sort {
		if strings.HasPrefix(k, mediaMetaAliasPrefix) {
			return true
		}
	}
	return false
}
