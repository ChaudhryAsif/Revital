using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.DependencyInjection;
using System;
using System.Threading;
using System.Threading.Tasks;

namespace HrManagement.Service
{
    public class UserStatusUpdater : IHostedService, IDisposable
    {
        private Timer? _timer;
        private readonly IServiceProvider _serviceProvider;

        public UserStatusUpdater(IServiceProvider serviceProvider)
        {
            _serviceProvider = serviceProvider;
        }
        public Task StartAsync(CancellationToken cancellationToken)
        {
            _timer = new Timer(UpdateOnlineUsers, null, TimeSpan.Zero, TimeSpan.FromMinutes(1));
            return Task.CompletedTask;
        }
        private void UpdateOnlineUsers(object? state)
        {
            using (var scope = _serviceProvider.CreateScope())
            {
                var hub = scope.ServiceProvider.GetRequiredService<ChatHub>();
                foreach (var userId in ChatHub.GetOnlineUserIds())
                {
                    hub.UpdateUserStatusAsync(userId, true).GetAwaiter().GetResult();
                }

            }
        }

        public Task StopAsync(CancellationToken cancellationToken)
        {
            _timer?.Change(Timeout.Infinite, 0);
            return Task.CompletedTask;
        }
        public void Dispose()
        {
            _timer?.Dispose();
        }
    }
}
