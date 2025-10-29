namespace HrManagement.Models.Chat
{
    public class ChatItem
    {
        public int Id { get; set; }
        public string Type { get; set; }   // "direct" or "group"
        public string Title { get; set; }

        public string Last { get; set; }
        public string LastMessageType { get; set; }   // ⭐ Added
        public string LastAt { get; set; }
        public int? Unread { get; set; }

        // For direct chats
        public Presence Presence { get; set; }
        public string Avatar { get; set; }
        public bool Blocked { get; set; }

        // For group chats
        public string? MembersJson { get; set; }
        public string? VisibleTo { get; set; }
        public string? GroupDescription { get; set; } // ⭐ Added earlier
        public string? Departments { get; set; } // ⭐ Added earlier
        public string? Sites { get; set; } // ⭐ Added earlier
        public string? DepartmentsSubCategories { get; set; } // ⭐ Added earlier
    }

    public class Presence
    {
        public bool Online { get; set; }
        public string LastSeen { get; set; }
    }

//    public class Member
//    {
//        public int Id { get; set; }
//        public string Name { get; set; }
//    }
}

