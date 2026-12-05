using Postgrest;
using PyraMed.Api.Models;

namespace backend.Services;

public record DemoRow(Guid Id, bool IsDemo, Guid? ScenarioId);

public interface IScenarioResetStore
{
    Task<Scenario?> FindScenarioAsync(Guid id, CancellationToken ct);
    Task<List<DemoRow>> AlertsAsync(Guid scenarioId, CancellationToken ct);
    Task<List<DemoRow>> VitalsAsync(Guid scenarioId, CancellationToken ct);
    Task<List<DemoRow>> PatientsAsync(Guid scenarioId, CancellationToken ct);
    Task DeleteAlertAsync(Guid id, CancellationToken ct);
    Task DeleteVitalAsync(Guid id, CancellationToken ct);
    Task DeletePatientAsync(Guid id, CancellationToken ct);
    Task RewindAsync(Scenario scenario, CancellationToken ct);
}

public class ScenarioResetService(IScenarioResetStore store)
{
    // Audit entries are kept on purpose: the log is append-only.
    public async Task<bool> ResetAsync(Guid scenarioId, CancellationToken ct = default)
    {
        var scenario = await store.FindScenarioAsync(scenarioId, ct);
        if (scenario is null) return false;

        bool Safe(DemoRow r) => r.IsDemo && r.ScenarioId == scenarioId;

        foreach (var r in (await store.AlertsAsync(scenarioId, ct)).Where(Safe))
            await store.DeleteAlertAsync(r.Id, ct);
        foreach (var r in (await store.VitalsAsync(scenarioId, ct)).Where(Safe))
            await store.DeleteVitalAsync(r.Id, ct);

        // Clear the foreign key before deleting the patient.
        scenario.PatientId = null;
        scenario.CurrentBeat = 0;
        await store.RewindAsync(scenario, ct);

        foreach (var r in (await store.PatientsAsync(scenarioId, ct)).Where(Safe))
            await store.DeletePatientAsync(r.Id, ct);

        return true;
    }
}

public class SupabaseScenarioResetStore(Supabase.Client db) : IScenarioResetStore
{
    public async Task<Scenario?> FindScenarioAsync(Guid id, CancellationToken ct) =>
        (await db.From<Scenario>()
            .Filter("scenario_id", Constants.Operator.Equals, id.ToString())
            .Get(ct)).Models.FirstOrDefault();

    public async Task<List<DemoRow>> AlertsAsync(Guid s, CancellationToken ct) =>
        (await db.From<Alert>()
            .Filter("scenario_id", Constants.Operator.Equals, s.ToString())
            .Get(ct)).Models
            .Select(x => new DemoRow(x.AlertId, x.IsDemo, x.ScenarioId)).ToList();

    public async Task<List<DemoRow>> VitalsAsync(Guid s, CancellationToken ct) =>
        (await db.From<VitalRecord>()
            .Filter("scenario_id", Constants.Operator.Equals, s.ToString())
            .Get(ct)).Models
            .Select(x => new DemoRow(x.VitalId, x.IsDemo, x.ScenarioId)).ToList();

    public async Task<List<DemoRow>> PatientsAsync(Guid s, CancellationToken ct) =>
        (await db.From<Patient>()
            .Filter("scenario_id", Constants.Operator.Equals, s.ToString())
            .Get(ct)).Models
            .Select(x => new DemoRow(x.PatientId, x.IsDemo, x.ScenarioId)).ToList();

    public Task DeleteAlertAsync(Guid id, CancellationToken ct) =>
        db.From<Alert>().Filter("alert_id", Constants.Operator.Equals, id.ToString())
            .Delete(cancellationToken: ct);

    public Task DeleteVitalAsync(Guid id, CancellationToken ct) =>
        db.From<VitalRecord>().Filter("vital_id", Constants.Operator.Equals, id.ToString())
            .Delete(cancellationToken: ct);

    public Task DeletePatientAsync(Guid id, CancellationToken ct) =>
        db.From<Patient>().Filter("patient_id", Constants.Operator.Equals, id.ToString())
            .Delete(cancellationToken: ct);

    public Task RewindAsync(Scenario scenario, CancellationToken ct) =>
        db.From<Scenario>().Update(scenario, cancellationToken: ct);
}