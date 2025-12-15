namespace HrManagement.Models
{
    public class TemplateRecipient
    {
        public int Id { get; set; }
        public int TemplateId { get; set; }
        public string RecipientName { get; set; }
        public string RecipientEmail { get; set; }
        public int SigningOrder { get; set; }
        public string Status { get; set; } = "Pending";
        public DateTime? SignedDate { get; set; }
        public int? CreatedById { get; set; }
        public string CreatedBy { get; set; }
        public DateTime CreatedDate { get; set; } = DateTime.Now;
        public int? ModifiedById { get; set; }
        public string ModifiedBy { get; set; }
        public DateTime? ModifiedDate { get; set; }
        public bool IsActive { get; set; } = true;
    }

    public class TemplateSignatureWorkflow
    {
        public int Id { get; set; }
        public int TemplateId { get; set; }
        public int CurrentRecipientOrder { get; set; } = 1;
        public string WorkflowStatus { get; set; } = "Not Started";
        public DateTime? StartedDate { get; set; }
        public DateTime? CompletedDate { get; set; }
        public DateTime CreatedDate { get; set; } = DateTime.Now;
        public DateTime? ModifiedDate { get; set; }
        public bool IsActive { get; set; } = true;
    }

    public class RecipientViewModel
    {
        public int Id { get; set; }
        public string Name { get; set; }
        public string Email { get; set; }
        public int SigningOrder { get; set; }
        public string Status { get; set; }
        public bool IsPrimary { get; set; }  // ? NEW: Add IsPrimary flag
    }

    public class AddRecipientsRequest
    {
        public int TemplateId { get; set; }
        public List<RecipientViewModel> Recipients { get; set; }
    }
}