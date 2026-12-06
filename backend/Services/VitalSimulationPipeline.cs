using backend.Audit;
using PyraMed.Api.Dtos;
using PyraMed.Api.Models;

namespace backend.Services;

public sealed record VitalSimulationResult(
    VitalRecord Vital,
    CdsEvaluationDto Evaluation,
    Alert? Alert);

public interface IVitalSimulationPipeline
{
    Task<VitalSimulationResult> SaveAndEvaluateAsync(
        Patient patient,
        int heartRate,
        int spo2,
        bool isDemo = false,
        Guid? scenarioId = null,
        CancellationToken cancellationToken = default);
}

/// <summary>
/// Shared save-and-evaluate pipeline used by the background simulator and
/// scripted scenarios. Keeping this work in one service ensures both paths
/// persist the same telemetry and alert shape.
/// </summary>
public sealed class VitalSimulationPipeline(
    Supabase.Client supabase,
    CdsValidationEngine cds,
    IAuditLogRepository audit) : IVitalSimulationPipeline
{
    public const int NormalHeartRate = 80;
    public const int NormalSpO2 = 98;
    public const int OutOfRangeHeartRate = 131;

    public async Task<VitalSimulationResult> SaveAndEvaluateAsync(
        Patient patient,
        int heartRate,
        int spo2,
        bool isDemo = false,
        Guid? scenarioId = null,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(patient);

        var vital = new VitalRecord
        {
            PatientId = patient.PatientId,
            HeartRate = heartRate,
            SpO2 = spo2,
            RecordedAt = DateTime.UtcNow,
            IsDemo = isDemo,
            ScenarioId = scenarioId
        };

        await supabase.From<VitalRecord>().Insert(vital);

        var evaluation = cds.Evaluate(vital);
        Alert? alert = null;

        if (!string.Equals(evaluation.RiskLevel, "Low", StringComparison.OrdinalIgnoreCase))
        {
            alert = new Alert
            {
                PatientId = patient.PatientId,
                Severity = string.Equals(evaluation.RiskLevel, "High", StringComparison.OrdinalIgnoreCase)
                    ? "critical"
                    : "warning",
                IsActive = true,
                IsDemo = isDemo,
                ScenarioId = scenarioId
            };

            await supabase.From<Alert>().Insert(alert);

            if (isDemo)
            {
                await audit.AppendAsync(
                    new AuditAppendRequest(
                        "scenario-runner",
                        "Scenario Runner",
                        "system",
                        patient.PatientId.ToString(),
                        AuditAction.Edit,
                        ["heart_rate", "spo2", "alert"],
                        IsDemo: true,
                        ScenarioId: scenarioId),
                    cancellationToken);
            }
        }

        return new VitalSimulationResult(vital, evaluation, alert);
    }
}
