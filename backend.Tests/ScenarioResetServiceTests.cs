using backend.Services;
using PyraMed.Api.Models;
using Xunit;

public class ScenarioResetServiceTests
{
    private sealed class FakeStore(Guid id) : IScenarioResetStore
    {
        public static readonly Guid Demo = Guid.NewGuid(), Real = Guid.NewGuid(), Other = Guid.NewGuid();
        public List<Guid> Deleted { get; } = new();

        // Deliberately returns unsafe rows to check that the service rejects them.
        private Task<List<DemoRow>> Rows() => Task.FromResult(new List<DemoRow>
        {
            new(Demo, true, id), new(Real, false, null), new(Other, true, Guid.NewGuid())
        });
        private Task Delete(Guid x) { Deleted.Add(x); return Task.CompletedTask; }

        public Task<Scenario?> FindScenarioAsync(Guid s, CancellationToken ct) =>
            Task.FromResult<Scenario?>(s == id ? new Scenario { ScenarioId = id, CurrentBeat = 4 } : null);
        public Task<List<DemoRow>> AlertsAsync(Guid s, CancellationToken ct) => Rows();
        public Task<List<DemoRow>> VitalsAsync(Guid s, CancellationToken ct) => Rows();
        public Task<List<DemoRow>> PatientsAsync(Guid s, CancellationToken ct) => Rows();
        public Task DeleteAlertAsync(Guid x, CancellationToken ct) => Delete(x);
        public Task DeleteVitalAsync(Guid x, CancellationToken ct) => Delete(x);
        public Task DeletePatientAsync(Guid x, CancellationToken ct) => Delete(x);
        public Task RewindAsync(Scenario s, CancellationToken ct) => Task.CompletedTask;
    }

    [Fact]
    public async Task Reset_DeletesOnlyThisScenariosDemoRows()
    {
        var id = Guid.NewGuid();
        var store = new FakeStore(id);

        Assert.True(await new ScenarioResetService(store).ResetAsync(id));

        Assert.Equal(3, store.Deleted.Count);
        Assert.All(store.Deleted, x => Assert.Equal(FakeStore.Demo, x));
    }

    [Fact]
    public async Task Reset_UnknownScenario_DeletesNothing()
    {
        var store = new FakeStore(Guid.NewGuid());

        Assert.False(await new ScenarioResetService(store).ResetAsync(Guid.NewGuid()));
        Assert.Empty(store.Deleted);
    }
}