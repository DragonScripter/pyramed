using backend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace backend.Controllers;

public record ResetRequest(Guid ScenarioId);

[ApiController]
[Authorize]
[Route("api/scenario")]
public class ScenarioController(ScenarioResetService reset) : ControllerBase
{
    [HttpPost("reset")]
    public async Task<IActionResult> Reset(ResetRequest request, CancellationToken ct) =>
        await reset.ResetAsync(request.ScenarioId, ct)
            ? Ok(new { message = "Scenario reset." })
            : NotFound();
}