namespace HrManagement.Models.Chat
{
    public class ChatGroup
    {
        public int? GroupId { get; set; }
        public string? GroupName { get; set; }
        public string? Title { get; set; }
        public string? GroupDescription { get; set; }
        public string? Avatar { get; set; }
        public bool IsActive { get; set; }

        public string? LastMessage { get; set; }
        public string? LastMessageType { get; set; }   // ⭐ Added
        public DateTime? LastAt { get; set; }
        public int? UnreadCount { get; set; }

        // JSON fields 
        public string? Departments { get; set; }
        public string? DepartmentsSubCategories { get; set; }
        public string? Employees { get; set; }
        public string? Sites { get; set; }
    }
}
