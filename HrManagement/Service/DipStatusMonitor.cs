using Dapper;
using HrManagement.Data;
using HrManagement.Helpers;
using Microsoft.Data.SqlClient;

namespace HrManagement.Service
{
    public class DipStatusMonitor : BackgroundService
    {
        private readonly IConfiguration _configuration;
        private readonly ILogger<DipStatusMonitor> _logger;
        private readonly IServiceScopeFactory _scopeFactory;

        public DipStatusMonitor(IConfiguration configuration, ILogger<DipStatusMonitor> logger, IServiceScopeFactory scopeFactory)
        {
            _configuration = configuration;
            _logger = logger;
            _scopeFactory = scopeFactory;
        }

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            while (!stoppingToken.IsCancellationRequested)
            {
                await UpdateExpiredDipItems();
                await Task.Delay(TimeSpan.FromMinutes(1), stoppingToken); // check every 5 minutes
            }
        }
        private async Task UpdateExpiredDipItems()
        {
            try
            {
                using var scope = _scopeFactory.CreateScope();
                var context = scope.ServiceProvider.GetRequiredService<DataContext>();
                using var connection = context.CreateConnection();
                string sql = @"
                      UPDATE TrainingStructureCategory
                      SET Status = '1'
                      WHERE Status = '4' AND DipUntil <= @Now";

                await connection.ExecuteAsync(sql, new { Now = DateTime.UtcNow });

                 sql = @"
                      UPDATE TrainingStructure
                      SET Status = '1'
                      WHERE Status = '4' AND DipUntil <= @Now";

                await connection.ExecuteAsync(sql, new { Now = DateTime.UtcNow });
                sql = @"update Notifications set IsActive = 0";
                await connection.ExecuteAsync(sql, new { Now = DateTime.UtcNow });
                //_logger.LogInformation("DIP items updated to Publish.");
                // Log.LogInfo(sql);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error updating DIP items.");
            }
        }

    }

}
