package repository

// MediaListQuery is a list request ready for Mongo execution.
type MediaListQuery struct {
	Filter    any
	Sort      any
	Skip      int64
	Limit     int64
	NeedsMeta bool
}
