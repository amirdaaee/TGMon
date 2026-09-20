package mongo

import (
	"context"
	"errors"
	"math/rand"

	"github.com/amirdaaee/TGMon/internal/repository"
	"github.com/amirdaaee/TGMon/internal/types"
	"github.com/chenmingyong0423/go-mongox/v2/bsonx"
	"github.com/chenmingyong0423/go-mongox/v2/builder/aggregation"
	"github.com/chenmingyong0423/go-mongox/v2/builder/query"
	"github.com/chenmingyong0423/go-mongox/v2/builder/update"
	"go.mongodb.org/mongo-driver/v2/bson"
)

// MediaFileRepo is the MongoDB implementation of repository.MediaFileRepository.
type MediaFileRepo struct {
	collectionStore[types.MediaFileDoc]
}

var _ repository.MediaFileRepository = (*MediaFileRepo)(nil)

// NewMediaFileRepo returns a media file repository backed by the given client.
func NewMediaFileRepo(c *Client) *MediaFileRepo {
	return &MediaFileRepo{collectionStore: newCollectionStore[types.MediaFileDoc](c, filesCollectionName)}
}

func (r *MediaFileRepo) FindByUName(ctx context.Context, uname string) (*types.MediaFileDoc, error) {
	doc, err := r.coll.Finder().Filter(query.Eq(types.MediaFileDoc__UnameField, uname)).FindOne(ctx)
	return doc, mapNotFound(err)
}

func (r *MediaFileRepo) Count(ctx context.Context) (int64, error) {
	return r.coll.Finder().Count(ctx)
}

func (r *MediaFileRepo) CountByFileID(ctx context.Context, fileID int64) (int64, error) {
	return r.coll.Finder().Filter(bsonx.NewD().Add(types.MediaFileDoc__FileIDField, fileID).Build()).Count(ctx)
}

func (r *MediaFileRepo) ListByID(ctx context.Context) ([]*types.MediaFileDoc, error) {
	return r.coll.Finder().Sort(bson.D{{Key: "_id", Value: 1}}).Find(ctx)
}

func (r *MediaFileRepo) ListPage(ctx context.Context, q repository.MediaListQuery) ([]*types.MediaFileDoc, int64, error) {
	if q.NeedsMeta {
		return r.listPageWithMeta(ctx, q)
	}
	return r.listPageFilesOnly(ctx, q)
}

func (r *MediaFileRepo) listPageFilesOnly(ctx context.Context, q repository.MediaListQuery) ([]*types.MediaFileDoc, int64, error) {
	filter := q.Filter
	if filter == nil {
		filter = bson.D{}
	}
	sort := q.Sort
	if sort == nil {
		sort = bson.D{{Key: createdAtField, Value: -1}}
	}

	total, err := r.coll.Finder().Filter(filter).Count(ctx)
	if err != nil {
		return nil, 0, err
	}
	docs, err := r.coll.Finder().
		Filter(filter).
		Sort(sort).
		Skip(q.Skip).
		Limit(q.Limit).
		Find(ctx)
	if err != nil {
		return nil, 0, err
	}
	return docs, total, nil
}

type mediaListFacetResult struct {
	Data  []*types.MediaFileDoc `bson:"data"`
	Total []struct {
		Count int64 `bson:"count"`
	} `bson:"total"`
}

func (r *MediaFileRepo) listPageWithMeta(ctx context.Context, q repository.MediaListQuery) ([]*types.MediaFileDoc, int64, error) {
	sort := q.Sort
	if sort == nil {
		sort = bson.D{{Key: createdAtField, Value: -1}}
	}

	stages := aggregation.NewStageBuilder().
		Lookup(mediaExtCollectionName, "_metaArr", &aggregation.LookUpOptions{
			LocalField:   "_id",
			ForeignField: types.MediaExtendedMeta__MediaFileIDField,
		}).
		AddFields(bson.M{
			"meta": bson.M{
				"$mergeObjects": bson.A{
					bson.M{
						"Score":      0,
						"Likes":      0,
						"IsFavorite": false,
						"PlayCount":  0,
					},
					bson.M{"$ifNull": bson.A{bson.M{"$arrayElemAt": bson.A{"$_metaArr", 0}}, bson.M{}}},
				},
			},
		})

	if q.Filter != nil {
		stages = stages.Match(q.Filter)
	}

	stages = stages.
		Sort(sort).
		Facet(bson.D{
			{Key: "data", Value: bson.A{
				bson.D{{Key: "$skip", Value: q.Skip}},
				bson.D{{Key: "$limit", Value: q.Limit}},
				bson.D{{Key: "$project", Value: bson.M{"meta": 0, "_metaArr": 0}}},
			}},
			{Key: "total", Value: bson.A{
				bson.D{{Key: "$count", Value: "count"}},
			}},
		})

	var results []mediaListFacetResult
	if err := r.coll.Aggregator().Pipeline(stages.Build()).AggregateWithParse(ctx, &results); err != nil {
		return nil, 0, err
	}
	if len(results) == 0 {
		return []*types.MediaFileDoc{}, 0, nil
	}
	total := int64(0)
	if len(results[0].Total) > 0 {
		total = results[0].Total[0].Count
	}
	docs := results[0].Data
	if docs == nil {
		docs = []*types.MediaFileDoc{}
	}
	return docs, total, nil
}

func (r *MediaFileRepo) FindNeighbors(ctx context.Context, doc *types.MediaFileDoc) (*bson.ObjectID, *bson.ObjectID, error) {
	prevID, err := r.findNeighbor(ctx, doc, query.NewBuilder().Lt, -1)
	if err != nil && !errors.Is(err, repository.ErrNotFound) {
		return nil, nil, err
	}
	nextID, err := r.findNeighbor(ctx, doc, query.NewBuilder().Gt, 1)
	if err != nil && !errors.Is(err, repository.ErrNotFound) {
		return nil, nil, err
	}
	return prevID, nextID, nil
}

func (r *MediaFileRepo) FindRandom(ctx context.Context) (*types.MediaFileDoc, error) {
	total, err := r.Count(ctx)
	if err != nil {
		return nil, err
	}
	if total == 0 {
		return nil, repository.ErrNotFound
	}
	n := rand.Int63n(total)
	docs, err := r.coll.Finder().Skip(n).Limit(1).Find(ctx)
	if err != nil {
		return nil, err
	}
	if len(docs) == 0 {
		return nil, repository.ErrNotFound
	}
	return docs[0], nil
}

func (r *MediaFileRepo) SetThumbnail(ctx context.Context, id bson.ObjectID, name string) error {
	return r.setFields(ctx, id, update.Set(types.MediaFileDoc__ThumbnailField, name))
}

func (r *MediaFileRepo) SetUName(ctx context.Context, id bson.ObjectID, name string) error {
	return r.setFields(ctx, id, update.Set(types.MediaFileDoc__UnameField, name))
}

func (r *MediaFileRepo) SetHasHash(ctx context.Context, id bson.ObjectID, has bool) error {
	return r.setFields(ctx, id, update.Set(types.MediaFileDoc__HasHashField, has))
}

func (r *MediaFileRepo) SetSpriteAndVtt(ctx context.Context, id bson.ObjectID, sprite, vtt string) error {
	if err := r.setFields(ctx, id, update.Set(types.MediaFileDoc__SpriteField, sprite)); err != nil {
		return err
	}
	return r.setFields(ctx, id, update.Set(types.MediaFileDoc__VttField, vtt))
}

func (r *MediaFileRepo) SetSrt(ctx context.Context, id bson.ObjectID, srt string) error {
	return r.setFields(ctx, id, update.Set(types.MediaFileDoc__SrtField, srt))
}

func (r *MediaFileRepo) findNeighbor(ctx context.Context, doc *types.MediaFileDoc, qFactory func(string, any) *query.Builder, sort int) (*bson.ObjectID, error) {
	filter := qFactory(createdAtField, doc.CreatedAt).Build()
	srt := bsonx.NewD().Add(createdAtField, sort).Build()
	found, err := r.coll.Finder().Filter(filter).Sort(srt).FindOne(ctx)
	if err != nil {
		return nil, mapNotFound(err)
	}
	return &found.ID, nil
}

func (r *MediaFileRepo) setFields(ctx context.Context, id bson.ObjectID, updates bson.D) error {
	_, err := r.coll.Updater().Filter(query.Id(id)).Updates(updates).UpdateOne(ctx)
	return err
}
