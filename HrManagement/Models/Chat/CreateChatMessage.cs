namespace HrManagement.Models.Chat
{
    public class CreateChatMessage
    {
        public int? ReceiverId { get; set; }
        public int? GroupId { get; set; }  
        public string? MessageType { get; set; }
        public string? MessageText { get; set; }
        public string? ApprovedBy { get; set; }
    }
}
