package crd

import (
	"testing"

	. "github.com/onsi/ginkgo/v2"
	. "github.com/onsi/gomega"
)

func TestMediaListQuery(t *testing.T) {
	RegisterFailHandler(Fail)
	RunSpecs(t, "MediaList Query Suite")
}

var _ = Describe("parseMediaListQuery", func() {
	It("defaults page size and created_at sort", func() {
		q, err := parseMediaListQuery("")
		Expect(err).NotTo(HaveOccurred())
		Expect(q.Skip).To(Equal(int64(0)))
		Expect(q.Limit).To(Equal(int64(mediaListPageSize)))
		Expect(q.NeedsMeta).To(BeFalse())
		Expect(q.Sort).To(Equal(map[string]int{"created_at": -1}))
		Expect(q.Filter).To(BeNil())
	})

	It("maps page to skip", func() {
		q, err := parseMediaListQuery("page=2")
		Expect(err).NotTo(HaveOccurred())
		Expect(q.Skip).To(Equal(int64(2 * mediaListPageSize)))
		Expect(q.Limit).To(Equal(int64(mediaListPageSize)))
	})

	It("rewrites score and favorite aliases into meta paths", func() {
		q, err := parseMediaListQuery("score>=3&isFavorite=true&sort=-score")
		Expect(err).NotTo(HaveOccurred())
		Expect(q.NeedsMeta).To(BeTrue())
		Expect(q.Sort).To(Equal(map[string]int{"meta.Score": -1}))
		Expect(q.Filter).NotTo(BeNil())
	})

	It("expands seen=true to playCount>0", func() {
		q, err := parseMediaListQuery("seen=true")
		Expect(err).NotTo(HaveOccurred())
		Expect(q.NeedsMeta).To(BeTrue())
	})

	It("rewrites mime without needing meta lookup", func() {
		q, err := parseMediaListQuery("mime=/^video\\//&sort=-createdAt")
		Expect(err).NotTo(HaveOccurred())
		Expect(q.NeedsMeta).To(BeFalse())
		Expect(q.Sort).To(Equal(map[string]int{"created_at": -1}))
	})

	It("rejects unknown fields", func() {
		_, err := parseMediaListQuery("hacked=1")
		Expect(err).To(HaveOccurred())
		Expect(err.Error()).To(ContainSubstring("unknown filter field"))
	})

	It("rejects unknown sort fields", func() {
		_, err := parseMediaListQuery("sort=-password")
		Expect(err).To(HaveOccurred())
		Expect(err.Error()).To(ContainSubstring("unknown sort field"))
	})

	It("ignores client-controlled skip and limit", func() {
		q, err := parseMediaListQuery("page=1&skip=999&limit=1")
		Expect(err).NotTo(HaveOccurred())
		Expect(q.Skip).To(Equal(int64(mediaListPageSize)))
		Expect(q.Limit).To(Equal(int64(mediaListPageSize)))
	})

	It("accepts URL-encoded comparison operators", func() {
		q, err := parseMediaListQuery("score%3E%3D3&sort=-score")
		Expect(err).NotTo(HaveOccurred())
		Expect(q.NeedsMeta).To(BeTrue())
		Expect(q.Sort).To(Equal(map[string]int{"meta.Score": -1}))
	})
})
