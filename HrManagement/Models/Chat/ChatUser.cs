namespace HrManagement.Models.Chat
{
    public class ChatUser
    {
        public int? UserId { get; set; }
        public string? EmployeeCode { get; set; }
        public string? FirstName { get; set; }
        public string? Title { get; set; }
        public string? LastName { get; set; }
        public string? Email { get; set; }
        public string? Avatar { get; set; }
        public string? ProfilePhotoUrl { get; set; }
        public bool IsBlocked { get; set; }
        public bool IsActive { get; set; }
        public DateTime? LastLoginDate { get; set; }

        public string? LastMessage { get; set; }
        public string? LastMessageType { get; set; }   // ⭐ Added
        public DateTime? LastAt { get; set; }
        public int? UnreadCount { get; set; }
    }
}
