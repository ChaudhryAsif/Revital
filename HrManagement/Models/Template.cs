namespace HrManagement.Models
{
    public class Template
    {
        public int Id { get; set; }
        public string Name { get; set; }
        public string Description { get; set; }
        public string HtmlContent { get; set; }
        public string JsonData { get; set; }
        public int CreatedById { get; set; }
        public string CreatedBy { get; set; }
        public DateTime CreatedDate { get; set; }
        public int? ModifiedById { get; set; }
        public string ModifiedBy { get; set; }
        public DateTime? ModifiedDate { get; set; }
        public bool IsActive { get; set; }
        public bool IsPublished { get; set; }
        public bool IsTemplateEnabled { get; set; } // Flag to track if "Use Template" was clicked
        public string Status { get; set; } // Draft, WaitingForOthers, Completed
        public DateTime? CompletedDate { get; set; } // NEW: Date when marked as completed
    }

    public class TemplatePageElement
    {
        public string Id { get; set; }
        public string Type { get; set; }
        public string Content { get; set; }
        public string Styles { get; set; }
        public Dictionary<string, object> Properties { get; set; }
    }

    public class TemplatePage
    {
        public int PageNumber { get; set; }
        public List<TemplatePageElement> Elements { get; set; }
    }

    public class TemplateData
    {
        public int? Id { get; set; }
        public string Name { get; set; }
        public string Description { get; set; }
        public List<TemplatePage> Pages { get; set; }
    }
}