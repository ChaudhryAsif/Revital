using Dapper;
using DocumentFormat.OpenXml.Drawing.Wordprocessing;
using HrManagement.Helpers;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Data.SqlClient;
using System.Collections.Concurrent;

namespace HrManagement.Service
{
    public class ChatHub : Hub
    {
        private static readonly ConcurrentDictionary<string, string> _connections = new();
        private readonly IConfiguration _configuration;

        public ChatHub(IConfiguration configuration)
        {
            _configuration = configuration;
        }
        public override async Task OnConnectedAsync()
        {
            try
            {
                var userId = Context.GetHttpContext()?.Request.Query["userId"].ToString();
                if (!string.IsNullOrEmpty(userId))
                {
                    _connections[userId] = Context.ConnectionId;
                    var groupIds = await GetUserGroupIdsAsync(userId);
                    foreach (var groupId in groupIds)
                    {
                        await Groups.AddToGroupAsync(Context.ConnectionId, groupId);
                    }
                    await UpdateUserStatusAsync(userId, true);
                }
                await base.OnConnectedAsync();
            }
            catch (Exception ex) {

                ExceptionLogger.LogException(ex);
            }
        }

        public override async Task OnDisconnectedAsync(Exception? exception)
        {
            var userId = Context.GetHttpContext()?.Request.Query["userId"].ToString();
            if (!string.IsNullOrEmpty(userId))
            {
                _connections.TryRemove(userId, out _);
                await UpdateUserStatusAsync(userId, false);
            }
            await base.OnDisconnectedAsync(exception);
        }
        public static IEnumerable<string> GetOnlineUserIds()
        {
            return _connections.Keys;
        }

        public static string? GetConnectionId(string userId)
        {
            _connections.TryGetValue(userId, out var connId);
            return connId;
        }
        public async Task SendMessage(string receiverId, object message)
        {
            var senderId = Context.UserIdentifier;

            if (!string.IsNullOrEmpty(receiverId))
            {
                await Clients.User(receiverId).SendAsync("ReceiveMessage", message);
            }

            if (!string.IsNullOrEmpty(senderId))
            {
                await Clients.User(senderId).SendAsync("ReceiveMessage", message);
            }
        }


        public async Task UpdateUserStatusAsync(string userId, bool isOnline)
        {
            var connectionString = _configuration.GetConnectionString("HRMS");
            if (!int.TryParse(userId, out int userIdInt))
            {
                return;
            }
            using (var connection = new SqlConnection(connectionString))
            {
                string sql = @"
                            UPDATE Users
                            SET 
                            IsOnline = @IsOnline,
                            LastSeen =  GETDATE()
                            WHERE UserId = @UserId";

                //await connection.ExecuteAsync(sql, new
                //{
                //    UserId = userIdInt,
                //    IsOnline = isOnline
                //});
            }
        }
        private async Task<List<string>> GetUserGroupIdsAsync(string userId)
        {
            var connectionString = _configuration.GetConnectionString("HRMS");
            using (var connection = new SqlConnection(connectionString))
            {
                string sql = @"
                             SELECT CAST(GroupId AS VARCHAR)
                             FROM Groups
                             ";
                var groupIds = await connection.QueryAsync<string>(sql);
                return groupIds.ToList();
            }
        }
    }
}
