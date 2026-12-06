
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.DependencyInjection;
using PyraMed.Api.Models;
using backend.Services;

namespace backend.BackgroundWorkers;

public class VitalSimulator : BackgroundService
{
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly ILogger<VitalSimulator> _logger;

    public VitalSimulator(
        IServiceScopeFactory scopeFactory,
        ILogger<VitalSimulator> logger)
    {
        _scopeFactory = scopeFactory;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(
        CancellationToken stoppingToken)
    {
        _logger.LogInformation("Patient vital simulator started.");

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                using var scope = _scopeFactory.CreateScope();

                var supabase = scope.ServiceProvider.GetRequiredService<Supabase.Client>();
                var pipeline = scope.ServiceProvider.GetRequiredService<IVitalSimulationPipeline>();

                // Retrieve admitted patients, excluding demo patients.
                var response = await supabase
                    .From<Patient>()
                    .Filter("status", Postgrest.Constants.Operator.Equals, "Admitted")
                    .Filter("is_demo", Postgrest.Constants.Operator.Equals, "false")
                    .Get(stoppingToken);

                var patients = response.Models;

                if (patients.Count > 0)
                {
                    foreach (var patient in patients)
                    {
                        await pipeline.SaveAndEvaluateAsync(
                            patient,
                            Random.Shared.Next(60, 141),
                            Random.Shared.Next(85, 101),
                            cancellationToken: stoppingToken);
                    }

                    _logger.LogInformation(
                        "Generated vital records for {Count} patients.",
                        patients.Count);
                }
                else
                {
                    _logger.LogInformation(
                        "No admitted patients found.");
                }
            }
            catch (OperationCanceledException)
                when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                _logger.LogError(
                    ex,
                    "An error occurred while simulating patient vitals.");
            }

            // Wait 3 seconds before the next simulation cycle
            try
            {
                await Task.Delay(
                    TimeSpan.FromSeconds(3),
                    stoppingToken);
            }
            catch (OperationCanceledException)
                when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
        }

        _logger.LogInformation("Patient vital simulator stopped.");
    }
}
