using Microsoft.AspNetCore.Authorization;
using Microsoft.IdentityModel.Protocols;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;
using backend.BackgroundWorkers;
using backend.Services;
using backend.Middleware;
using Microsoft.EntityFrameworkCore;
using backend.Audit;
using PyraMed.Api.Auth;

var builder = WebApplication.CreateBuilder(args);

// Fetch Supabase keys from appsettings.json
var supabaseUrl = builder.Configuration["Supabase:Url"] ?? "";
var supabaseKey = builder.Configuration["Supabase:Key"] ?? "";
var auditConnectionString = builder.Configuration.GetConnectionString("Default");

if (string.IsNullOrWhiteSpace(auditConnectionString))
{
    throw new InvalidOperationException(
        "Missing database configuration. Set ConnectionStrings:Default in " +
        "backend/appsettings.Development.json or set the " +
        "ConnectionStrings__Default environment variable before starting the API.");
}



// Register the Supabase client
builder.Services.AddScoped(provider =>
    new Supabase.Client(
        supabaseUrl,
        supabaseKey,
        new Supabase.SupabaseOptions
        {
            AutoRefreshToken = true,
            AutoConnectRealtime = true
        }));

// Ticket 27: Register the Supabase Auth Admin client.
// This client must only be used on the backend.
builder.Services.AddScoped(provider =>
    new Supabase.Gotrue.AdminClient(
        supabaseKey,
        new Supabase.Gotrue.ClientOptions
        {
            Url = $"{supabaseUrl.TrimEnd('/')}/auth/v1",
            Headers = new Dictionary<string, string>
            {
                { "apikey", supabaseKey }
            }
        }));

builder.Services.AddScoped<AuthService>();
builder.Services.AddScoped<ClinicalRules>();
builder.Services.AddScoped<OperationsMetricsService>();
builder.Services.AddHttpClient<IClinicalSummaryGenerator, OpenAiClinicalSummaryGenerator>(client =>
{
    client.Timeout = TimeSpan.FromSeconds(5);
});
//Ticket 27 subtask 1: Register the password hasher service
builder.Services.AddSingleton<IPasswordHasher, BCryptPasswordHasher>();
builder.Services.AddControllers();


 // Issue #45: Validate Supabase Auth access tokens
var supabaseIssuer = $"{supabaseUrl.TrimEnd('/')}/auth/v1";
var jwksUrl = $"{supabaseIssuer}/.well-known/jwks.json";

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.RequireHttpsMetadata = true;
        options.MapInboundClaims = false;

        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = supabaseIssuer,

            ValidateAudience = true,
            ValidAudience = "authenticated",

            ValidateLifetime = true,
            RequireExpirationTime = true,

            ValidateIssuerSigningKey = true,
            RequireSignedTokens = true,

            ValidAlgorithms = new[] { SecurityAlgorithms.EcdsaSha256 },

            NameClaimType = "sub"
        };

        options.ConfigurationManager =
            new ConfigurationManager<
                Microsoft.IdentityModel.Protocols.OpenIdConnect.OpenIdConnectConfiguration>(
                jwksUrl,
                new SupabaseJwksConfigurationRetriever(),
                new HttpDocumentRetriever
                {
                    RequireHttps = true
                });
    });

builder.Services.AddAuthorization(options =>
{
    options.AddPolicy(StaffPermissions.UsersRead, policy =>
    {
        policy.RequireAuthenticatedUser();
        policy.AddRequirements(
            new StaffPermissionRequirement(StaffPermissions.UsersRead));
    });

    options.AddPolicy(StaffPermissions.UsersWrite, policy =>
    {
        policy.RequireAuthenticatedUser();
        policy.AddRequirements(
            new StaffPermissionRequirement(StaffPermissions.UsersWrite));
    });
    options.AddPolicy(StaffPermissions.AuditRead, policy =>
    {
        policy.RequireAuthenticatedUser();
        policy.AddRequirements(
            new StaffPermissionRequirement(StaffPermissions.AuditRead));
    });
});

builder.Services.AddScoped<
    IAuthorizationHandler,
    StaffPermissionHandler>();

// Ticket 13: C# Asynchronous Patient Monitoring Engine
builder.Services.AddHostedService<VitalSimulator>();
builder.Services.AddScoped<IVitalSimulationPipeline, VitalSimulationPipeline>();
//Ticket10
builder.Services.AddSingleton<backend.Services.CdsValidationEngine>();
builder.Services.AddScoped<IBodyCompositionService, BodyCompositionService>();
//ticket 25 audit log
builder.Services.AddDbContext<AuditDbContext>(o =>
    o.UseNpgsql(auditConnectionString));

builder.Services.AddScoped<IAuditLogRepository, AuditLogRepository>();
builder.Services.AddScoped<IStaffUserResolver, SupabaseStaffUserResolver>();
builder.Services.AddScoped<PatientAuditFilter>();
//ticket 30
builder.Services.AddScoped<IScenarioResetStore, SupabaseScenarioResetStore>();
builder.Services.AddScoped<ScenarioResetService>();
builder.Services.AddSingleton<IClinicalRuleStore, ClinicalRuleStore>();
builder.Services.AddControllers()
    .AddJsonOptions(o => o.JsonSerializerOptions.Converters.Add(
        new System.Text.Json.Serialization.JsonStringEnumConverter()));
// Configure CORS for React
builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowReactApp", policy =>
    {
        policy.WithOrigins(
                "http://localhost:5173",
                "https://pyramed.minte.tech")
              .AllowAnyHeader()
              .AllowAnyMethod();
    });
});

var app = builder.Build();
//testing for ticket 49
// if (app.Environment.IsDevelopment())
// {
//     app.Use(async (ctx, next) =>
//     {
//         if (ctx.Request.Headers.TryGetValue("X-Dev-Role", out var role))
//         {
//             ctx.User = new System.Security.Claims.ClaimsPrincipal(
//                 new System.Security.Claims.ClaimsIdentity(
//                     new[] { new System.Security.Claims.Claim(System.Security.Claims.ClaimTypes.Role, role.ToString()) },
//                     "dev"));
//         }
//         await next();
//     });
// }

// Configure the HTTP request pipeline
app.UseHttpsRedirection();


app.UseCors("AllowReactApp");

app.UseAuthentication();
app.UseAuthorization();


app.MapControllers();

app.MapGet("/", () =>
    "PyraMed Core Backend API is live and connected!");

app.Run();
