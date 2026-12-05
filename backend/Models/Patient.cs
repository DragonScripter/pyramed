using Postgrest.Attributes;
using Postgrest.Models;

namespace PyraMed.Api.Models
{
    [Table("patients")]
    public class Patient : BaseModel
    {
        [PrimaryKey("patient_id", false)]
        public Guid PatientId { get; set; }

        [Column("name")]
        public string Name { get; set; } = string.Empty;

        [Column("age")]
        public int Age { get; set; }

        [Column("status")]
        public string Status { get; set; } = "Admitted";

        [Column("created_at", ignoreOnInsert: true, ignoreOnUpdate: true)]
        public DateTime CreatedAt { get; set; }

        [Column("avatar_url")]
        public string? AvatarUrl { get; set; }

        [Column("is_demo")] public bool IsDemo { get; set; }
        [Column("scenario_id")] public Guid? ScenarioId { get; set; }
        [Column("bed")] public string? Bed { get; set; }
    }
}