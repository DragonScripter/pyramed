using backend.Audit;
using backend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PyraMed.Api.Models;

namespace backend.Controllers;

public record ResetRequest(Guid ScenarioId);
public record AdvanceRequest(Guid ScenarioId);

[ApiController]
[Authorize]
[Route("api/scenario")]
public class ScenarioController(
    ScenarioResetService reset,
    Supabase.Client supabase,
    IAuditLogRepository audit,
    IVitalSimulationPipeline pipeline) : ControllerBase
{
    private static readonly SemaphoreSlim ScenarioLock = new(1, 1);

    // Ticket 29: Start a new scripted scenario.
    [HttpPost("start")]
    public async Task<IActionResult> Start(CancellationToken ct)
    {
        var scenario = new Scenario
        {
            PatientId = null,
            CurrentBeat = 0
        };

        var response = await supabase
            .From<Scenario>()
            .Insert(scenario, cancellationToken: ct);

        var created = response.Models.FirstOrDefault();

        if (created is null || created.ScenarioId == Guid.Empty)
        {
            return StatusCode(500, new
            {
                message = "Scenario could not be created."
            });
        }

        return Ok(new
        {
            scenarioId = created.ScenarioId
        });
    }

    // Ticket 29: Advance to the next scenario beat.
    [HttpPost("advance")]
    public async Task<IActionResult> Advance(
    AdvanceRequest request,
    CancellationToken ct)
    {
        await ScenarioLock.WaitAsync(ct);

        try
        {
            return await AdvanceCoreAsync(request, ct);
        }
        finally
        {
            ScenarioLock.Release();
        }
    }

    private async Task<IActionResult> AdvanceCoreAsync(
        AdvanceRequest request,
        CancellationToken ct)
    {
        var response = await supabase
            .From<Scenario>()
            .Filter(
                "scenario_id",
                Postgrest.Constants.Operator.Equals,
                request.ScenarioId.ToString())
            .Get(ct);

        var scenario = response.Models.FirstOrDefault();

        // Unknown scenario.
        if (scenario is null)
        {
            return NotFound(new
            {
                message = "Scenario not found."
            });
        }

        // Prevent advancing beyond the final beat.
        if (scenario.CurrentBeat >= 4)
        {
            return Conflict(new
            {
                message = "Scenario is already complete."
            });
        }

        var nextBeat = scenario.CurrentBeat + 1;
        string description;

        switch (nextBeat)
        {
            case 1:
                // Create and admit a tagged demo patient.
                var patient = new Patient
                {
                    Name = "Demo Patient",
                    Age = 45,
                    Status = "Admitted",
                    Bed = "Demo-01",
                    IsDemo = true,
                    ScenarioId = scenario.ScenarioId
                };

                var patientResponse = await supabase
                    .From<Patient>()
                    .Insert(patient, cancellationToken: ct);

                var createdPatient =
                    patientResponse.Models.FirstOrDefault();

                if (createdPatient is null ||
                    createdPatient.PatientId == Guid.Empty)
                {
                    return StatusCode(500, new
                    {
                        message = "Demo patient could not be created."
                    });
                }

                // Associate the patient with the scenario.
                scenario.PatientId = createdPatient.PatientId;

                // Record the demo patient registration.
                await audit.AppendAsync(
                    new AuditAppendRequest(
                        "scenario-runner",
                        "Scenario Runner",
                        "system",
                        createdPatient.PatientId.ToString(),
                        AuditAction.Edit,
                        ["name", "age", "status", "bed"],
                        IsDemo: true,
                        ScenarioId: scenario.ScenarioId),
                    ct);

                description =
                    "Demo patient admitted and assigned a bed.";

                break;
            case 2:
                {
                    // Generate normal vital readings.
                    var demoPatient = await FindDemoPatientAsync(scenario, ct);

                    if (demoPatient is null)
                    {
                        return Conflict(new
                        {
                            message = "Demo patient not found."
                        });
                    }

                    var result = await pipeline.SaveAndEvaluateAsync(
                        demoPatient,
                        VitalSimulationPipeline.NormalHeartRate,
                        VitalSimulationPipeline.NormalSpO2,
                        isDemo: true,
                        scenarioId: scenario.ScenarioId,
                        cancellationToken: ct);

                    if (result.Alert is not null)
                    {
                        return Conflict(new
                        {
                            message = "Normal vitals unexpectedly generated an alert."
                        });
                    }

                    description = "Normal vitals (heart rate 80 bpm, SpO2 98%) recorded without an alert.";
                    break;
                }

            case 3:
                {
                    // Generate abnormal vitals to trigger clinical decision support.
                    var demoPatient = await FindDemoPatientAsync(scenario, ct);

                    if (demoPatient is null)
                    {
                        return Conflict(new
                        {
                            message = "Demo patient not found."
                        });
                    }

                    var result = await pipeline.SaveAndEvaluateAsync(
                        demoPatient,
                        VitalSimulationPipeline.OutOfRangeHeartRate,
                        VitalSimulationPipeline.NormalSpO2,
                        isDemo: true,
                        scenarioId: scenario.ScenarioId,
                        cancellationToken: ct);

                    if (result.Alert is null)
                    {
                        return Conflict(new
                        {
                            message = "Abnormal vitals did not generate an alert."
                        });
                    }

                    description = "Out-of-range heart rate (131 bpm) recorded and an alert generated.";
                    break;
                }

            case 4:
                {
                    // Confirm that the scenario's active alert exists.
                    var demoPatient = await FindDemoPatientAsync(scenario, ct);

                    if (demoPatient is null)
                    {
                        return Conflict(new
                        {
                            message = "Demo patient not found."
                        });
                    }

                    var alertResponse = await supabase
                        .From<Alert>()
                        .Filter(
                            "scenario_id",
                            Postgrest.Constants.Operator.Equals,
                            scenario.ScenarioId.ToString())
                        .Filter(
                            "patient_id",
                            Postgrest.Constants.Operator.Equals,
                            demoPatient.PatientId.ToString())
                        .Filter(
                            "is_demo",
                            Postgrest.Constants.Operator.Equals,
                            "true")
                        .Filter(
                            "is_active",
                            Postgrest.Constants.Operator.Equals,
                            "true")
                        .Get(ct);

                    if (!alertResponse.Models.Any())
                    {
                        return Conflict(new
                        {
                            message = "No active demo alert found."
                        });
                    }

                    description = "Active demo alert confirmed. Scenario completed.";
                    break;
                }

            default:
                return Conflict(new
                {
                    message = "Invalid scenario beat."
                });
        }

        // Save the beat only after successful execution.
        scenario.CurrentBeat = nextBeat;

        await supabase
            .From<Scenario>()
            .Update(scenario, cancellationToken: ct);

        return Ok(new
        {
            beat = scenario.CurrentBeat,
            description,
            patientId = scenario.PatientId
        });
    }

    // Retrieve only the demo patient belonging to this scenario.
    private async Task<Patient?> FindDemoPatientAsync(
        Scenario scenario,
        CancellationToken ct)
    {
        if (scenario.PatientId is null)
        {
            return null;
        }

        var response = await supabase
            .From<Patient>()
            .Filter(
                "patient_id",
                Postgrest.Constants.Operator.Equals,
                scenario.PatientId.Value.ToString())
            .Filter(
                "scenario_id",
                Postgrest.Constants.Operator.Equals,
                scenario.ScenarioId.ToString())
            .Filter(
                "is_demo",
                Postgrest.Constants.Operator.Equals,
                "true")
            .Get(ct);

        return response.Models.FirstOrDefault();
    }
    // Ticket 30: Existing scenario reset endpoint.
    [HttpPost("reset")]
    public async Task<IActionResult> Reset(
        ResetRequest request,
        CancellationToken ct)
    {
        await ScenarioLock.WaitAsync(ct);

        try
        {
            return await reset.ResetAsync(request.ScenarioId, ct)
                ? Ok(new { message = "Scenario reset." })
                : NotFound();
        }
        finally
        {
            ScenarioLock.Release();
        }
    }
}