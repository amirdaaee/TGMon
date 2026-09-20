package crd

import (
	"context"
	"fmt"
	"net/http"

	"github.com/amirdaaee/TGMon/internal/log"
	"github.com/amirdaaee/TGMon/internal/repository"
	"github.com/amirdaaee/TGMon/internal/types"
	wtypes "github.com/amirdaaee/TGMon/internal/web/types"
	"github.com/gin-gonic/gin"
	"go.mongodb.org/mongo-driver/v2/bson"
	"go.uber.org/zap"
)

// MediaHandler implements IHandler for media resources.
type MediaHandler struct {
	media repository.MediaFileRepository
	meta  repository.MediaExtendedMetaRepository
	ll    *zap.Logger
}

var _ IReadHandler[types.MediaFileDoc] = (*MediaHandler)(nil)
var _ IListHandler = (*MediaHandler)(nil)
var _ IDeleteHandler = (*MediaHandler)(nil)

// =====
// @Summary	Read media
// @Tags		media
// @Produce	json
// @Param		id	path	string	true	"Media ID"
// @Success	200	{object}	MediaReadResType
// @Router		/api/media/{id}/ [get]
// @Security	ApiKeyAuth
func (h *MediaHandler) BindReadRequest(g *gin.Context) (bson.ObjectID, error) {
	var qID MediaReadReqType
	if err := g.ShouldBindUri(&qID); err != nil {
		return bson.ObjectID{}, err
	}
	idObj, err := bson.ObjectIDFromHex(qID.ID)
	if err != nil {
		return bson.ObjectID{}, fmt.Errorf("invalid id: %w", err)
	}
	return idObj, nil
}
func (h *MediaHandler) MarshalReadResponse(g *gin.Context, v *types.MediaFileDoc) (any, error) {
	ll := h.ll.Named("MarshalReadResponse")
	prevDocID, nextDocID, err := h.media.FindNeighbors(g.Request.Context(), v)
	if err != nil {
		ll.With(zap.Error(err)).Error("error finding neighbor documents")
	}
	meta, err := h.metaFor(g.Request.Context(), v.ID)
	if err != nil {
		return nil, err
	}
	return MediaReadResType{
		MediaWithMetaType: MediaWithMetaType{
			Media: v,
			Meta:  meta,
		},
		PervID: prevDocID,
		NextID: nextDocID,
	}, nil
}

// @Summary	List media
// @Tags		media
// @Produce	json
// @Param		page	query	int		false	"0-based page (page size fixed at 12)"
// @Param		sort	query	string	false	"comma-separated fields; prefix - for desc, + for asc (score,likes,lastPlayedAt,createdAt,mime,fileName,uname)"
// @Param		filter	query	string	false	"advanced mgs filter expression, e.g. (score>=3 OR likes>=10) and isFavorite=true"
// @Param		score	query	string	false	"mgs field filter, e.g. score>=3"
// @Param		likes	query	string	false	"mgs field filter"
// @Param		isFavorite	query	bool	false	"favorite filter"
// @Param		playCount	query	string	false	"mgs field filter"
// @Param		lastPlayedAt	query	string	false	"mgs field filter (RFC3339)"
// @Param		seen	query	bool	false	"virtual: true => playCount>0"
// @Param		mime	query	string	false	"mgs field filter on mime type (regex supported)"
// @Param		fileName	query	string	false	"mgs field filter"
// @Param		uname	query	string	false	"mgs field filter"
// @Success	200		{object}	MediaListResType
// @Router		/api/media/ [get]
// @Security	ApiKeyAuth
func (h *MediaHandler) HandleList(g *gin.Context) (any, error) {
	q, err := parseMediaListQuery(g.Request.URL.RawQuery)
	if err != nil {
		return nil, wtypes.NewHttpError(err, http.StatusBadRequest)
	}
	docs, total, err := h.media.ListPage(g.Request.Context(), q)
	if err != nil {
		return nil, wtypes.NewHttpError(fmt.Errorf("error listing media: %w", err), http.StatusInternalServerError)
	}
	res := make([]*MediaWithMetaType, len(docs))
	for i, doc := range docs {
		_v := types.MediaFileDoc(*doc)
		meta, err := h.metaFor(g.Request.Context(), _v.ID)
		if err != nil {
			return nil, wtypes.NewHttpError(err, http.StatusInternalServerError)
		}
		res[i] = &MediaWithMetaType{
			Media: &_v,
			Meta:  meta,
		}
	}
	return MediaListResType{
		Media: res,
		Total: total,
	}, nil
}

// @Summary	Delete media
// @Tags		media
// @Produce	json
// @Param		id	path	string	true	"Media ID"
// @Success	200
// @Router		/api/media/{id}/ [delete]
// @Security	ApiKeyAuth
func (h *MediaHandler) BindDeleteRequest(g *gin.Context) (bson.ObjectID, error) {
	var qID MediaDelReqType
	if err := g.ShouldBindUri(&qID); err != nil {
		return bson.ObjectID{}, err
	}
	idObj, err := bson.ObjectIDFromHex(qID.ID)
	if err != nil {
		return bson.ObjectID{}, fmt.Errorf("invalid id: %w", err)
	}
	return idObj, nil
}

func (h *MediaHandler) metaFor(ctx context.Context, mediaFileID bson.ObjectID) (*types.MediaExtendedMeta, error) {
	doc, err := h.meta.GetOrCreateByMediaFileID(ctx, mediaFileID)
	if err != nil {
		return nil, fmt.Errorf("error getting media meta: %w", err)
	}
	return doc, nil
}

func NewMediaHandler(media repository.MediaFileRepository, meta repository.MediaExtendedMetaRepository) *MediaHandler {
	return &MediaHandler{
		media: media,
		meta:  meta,
		ll:    log.Named(log.WebModule, "MediaHandler"),
	}
}
