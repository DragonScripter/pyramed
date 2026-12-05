using Postgrest.Attributes;
using Postgrest.Models;

namespace PyraMed.Api.Models;

[Table("scenarios")]
public class Scenario : BaseModel
{
    [PrimaryKey("scenario_id", false)] public Guid ScenarioId { get; set; }
    [Column("patient_id")] public Guid? PatientId { get; set; }
    [Column("current_beat")] public int CurrentBeat { get; set; }
    [Column("created_at", ignoreOnInsert: true, ignoreOnUpdate: true)] public DateTime CreatedAt { get; set; }
}