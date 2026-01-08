namespace HrManagement.Models
{
    public class TemplateViewModel
    {
        public int Id { get; set; }
        public string Name { get; set; }
        public string Description { get; set; }
        public DateTime CreatedDate { get; set; }
        public DateTime? ModifiedDate { get; set; }
        public bool IsPublished { get; set; }
        public int PageCount { get; set; }

        // ✅ NEW: Add flag to show if template has any signatures
        public bool HasSignatures { get; set; }

        // Recipient information
        public List<RecipientSummary> Recipients { get; set; } = new List<RecipientSummary>();
    }

    public class RecipientSummary
    {
        public int Id { get; set; }
        public string Name { get; set; }
        public string Email { get; set; }
        public string Status { get; set; }
        public bool IsPrimary { get; set; }
        public int SigningOrder { get; set; }
        public string Initials { get; set; }
    }
}