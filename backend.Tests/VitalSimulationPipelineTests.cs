using backend.Services;
using PyraMed.Api.Models;
using Xunit;

namespace backend.Tests;

public sealed class VitalSimulationPipelineTests
{
    [Fact]
    public void ScenarioRates_UseExistingClinicalThresholds()
    {
        var engine = new CdsValidationEngine(new ClinicalRuleStore());

        Assert.Equal(80, VitalSimulationPipeline.NormalHeartRate);
        Assert.Equal(98, VitalSimulationPipeline.NormalSpO2);
        Assert.True(VitalSimulationPipeline.OutOfRangeHeartRate > 120);
        Assert.True(VitalSimulationPipeline.OutOfRangeHeartRate > 110);

        var normal = engine.Evaluate(new VitalRecord
        {
            HeartRate = VitalSimulationPipeline.NormalHeartRate,
            SpO2 = VitalSimulationPipeline.NormalSpO2
        });
        var abnormal = engine.Evaluate(new VitalRecord
        {
            HeartRate = VitalSimulationPipeline.OutOfRangeHeartRate,
            SpO2 = VitalSimulationPipeline.NormalSpO2
        });

        Assert.Equal("Low", normal.RiskLevel);
        Assert.NotEqual("Low", abnormal.RiskLevel);
    }
}
