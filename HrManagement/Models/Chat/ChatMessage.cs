namespace HrManagement.Models.Chat
{
    public class ChatMessage
    {
        public int? MessageId { get; set; }
        public int? From { get; set; }
        public string? Type { get; set; }
        public string? Body { get; set; }
        public string? Url { get; set; }
        public string? Name { get; set; }
        public string? At { get; set; }
        public string? Status { get; set; }
        public string? NameFile { get; set; }
        public string? Size { get; set; }
        public int? FromMe { get; set; }
        public DateTime? CreatedDate { get; set; }
    }
}
