---
name: dotnet-backend
description: Master skill for .NET backend development with SwarmAgents. Covers Clean Architecture, CQRS, EF Core, ASP.NET, testing patterns, and all backend agent conventions. Load this when working on any .NET backend project.
stack: dotnet
frameworks: [aspnetcore, entityframework]
version: 1.0.0
---

# .NET Backend Skill Pack

Comprehensive patterns, conventions, and agent instructions for .NET backend projects in the SwarmAgents ecosystem.

## Architecture: Clean Architecture

```
Solution.sln
├── {Project}.Domain/          Entities, Value Objects, Domain Events, Interfaces (ports)
├── {Project}.Application/     Use Cases (CQRS), DTOs, Validators, Behaviors
├── {Project}.Infrastructure/  EF Core, Repositories, Cache, External Services
└── {Project}.Api/             Controllers, Middleware, Contracts, Program.cs
```

### Layer rules (enforced by architect-reviewer)

| Layer | References | Forbidden |
|-------|-----------|-----------|
| Domain | Nothing (only BCL) | EF Core, HttpClient, DI, IConfiguration |
| Application | Domain only | Infrastructure, Api, EF Core |
| Infrastructure | Application | Api |
| Api | Application + Infrastructure | (none, composition root) |

## Domain layer

### Entity base class

```csharp
public abstract class Entity<TId> where TId : notnull
{
    public TId Id { get; protected set; } = default!;
    public override bool Equals(object? obj) =>
        obj is Entity<TId> other && Id.Equals(other.Id);
    public override int GetHashCode() => Id.GetHashCode();
}

public interface IAggregateRoot { }
```

### Value Object base class

```csharp
public abstract class ValueObject
{
    protected abstract IEnumerable<object?> GetEqualityComponents();
    public override bool Equals(object? obj) => ...;
    public override int GetHashCode() => ...;
    public static bool operator ==(ValueObject? a, ValueObject? b) => ...;
}
```

### Aggregate pattern

- Private parameterless constructor (for EF Core).
- Private constructor with all fields.
- Public static `Create()` factory method with validation.
- Public `Update()` method for mutations.
- All setters `private`.
- Throw `ArgumentException` for domain invariants.

### Value Object pattern

- Immutable (no setters, `{ get; }` only).
- Private constructor, public static `Create()` factory.
- Validation in `Create()`.
- `GetEqualityComponents()` returns structural components.

## Application layer

### CQRS via MediatR

Each use case is a folder with the triple:

```
Products/Commands/CreateProduct/
├── CreateProductCommand.cs       ← IRequest<TResult> record
├── CreateProductCommandValidator.cs ← FluentValidation AbstractValidator<T>
└── CreateProductCommandHandler.cs   ← IRequestHandler<T, TResult>
```

### Ports (interfaces)

```csharp
// In Application/Common/Abstractions/
public interface IProductsRepository
{
    Task<Product?> GetByIdAsync(Guid id, CancellationToken ct);
    Task<bool> ExistsBySkuAsync(string sku, CancellationToken ct);
    Task<(IReadOnlyList<Product> Items, int Total)> ListAsync(int page, int size, CancellationToken ct);
    Task AddAsync(Product product, CancellationToken ct);
    void Remove(Product product);
}

public interface IUnitOfWork
{
    Task<int> SaveChangesAsync(CancellationToken ct = default);
}

public interface IProductsCache
{
    Task<ProductDto?> GetAsync(Guid id, CancellationToken ct);
    Task SetAsync(ProductDto product, CancellationToken ct);
    Task RemoveAsync(Guid id, CancellationToken ct);
}
```

### Pipeline behaviors

```csharp
public sealed class ValidationBehavior<TRequest, TResponse>
    : IPipelineBehavior<TRequest, TResponse>
    where TRequest : notnull
{
    public async Task<TResponse> Handle(
        TRequest request, RequestHandlerDelegate<TResponse> next, CancellationToken ct)
    {
        // Auto-validate all requests with FluentValidation
    }
}
```

### DI registration

```csharp
public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        services.AddMediatR(cfg => cfg.RegisterServicesFromAssembly(...));
        services.AddValidatorsFromAssembly(...);
        services.AddTransient(typeof(IPipelineBehavior<,>), typeof(ValidationBehavior<,>));
        return services;
    }
}
```

### Custom exceptions

```csharp
public sealed class NotFoundException(string message) : Exception(message);
public sealed class ConflictException(string message) : Exception(message);
public sealed class ValidationException(IEnumerable<ValidationFailure> errors)
    : Exception("Validation failed")
{
    public IReadOnlyDictionary<string, string[]> Errors { get; } = ...;
}
```

## Infrastructure layer

### EF Core DbContext

```csharp
public sealed class AppDbContext(DbContextOptions<AppDbContext> options)
    : DbContext(options), IUnitOfWork
{
    public DbSet<Product> Products => Set<Product>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(AppDbContext).Assembly);
    }
}
```

### Entity configuration (Fluent API)

```csharp
public sealed class ProductConfiguration : IEntityTypeConfiguration<Product>
{
    public void Configure(EntityTypeBuilder<Product> builder)
    {
        builder.HasKey(p => p.Id);
        builder.OwnsOne(p => p.Sku, sku => sku.Property(s => s.Value).HasColumnName("Sku").HasMaxLength(32));
        builder.OwnsOne(p => p.Price, price => { price.Property(m => m.Amount).HasColumnName("PriceAmount"); price.Property(m => m.Currency).HasColumnName("PriceCurrency").HasMaxLength(3); });
    }
}
```

### Repository implementation

```csharp
public sealed class ProductsRepository(AppDbContext context) : IProductsRepository
{
    public Task<Product?> GetByIdAsync(Guid id, CancellationToken ct) =>
        context.Products.FirstOrDefaultAsync(p => p.Id == id, ct);

    public Task AddAsync(Product product, CancellationToken ct) =>
        context.Products.AddAsync(product, ct).AsTask();

    // ...
}
```

### Redis caching

```csharp
public sealed class RedisProductsCache(IDistributedCache cache) : IProductsCache
{
    private static readonly DistributedCacheEntryOptions Options = new()
    {
        SlidingExpiration = TimeSpan.FromMinutes(5),
        AbsoluteExpirationRelativeToNow = TimeSpan.FromHours(1)
    };

    public async Task<ProductDto?> GetAsync(Guid id, CancellationToken ct)
    {
        var bytes = await cache.GetAsync($"products:{id}", ct);
        return bytes is null ? null : JsonSerializer.Deserialize<ProductDto>(bytes);
    }
}
```

### DI registration

```csharp
public static IServiceCollection AddInfrastructure(
    this IServiceCollection services, IConfiguration config)
{
    services.AddDbContext<AppDbContext>(options =>
        options.UseMySql(connString, new MySqlServerVersion(new Version(8, 0, 36)),
            mysql => mysql.EnableRetryOnFailure(5, TimeSpan.FromSeconds(10), null)));

    services.AddScoped<IUnitOfWork>(sp => sp.GetRequiredService<AppDbContext>());
    services.AddScoped<IProductsRepository, ProductsRepository>();

    services.AddStackExchangeRedisCache(options =>
    {
        options.Configuration = redisConn;
        options.InstanceName = "app:";
    });
    services.AddScoped<IProductsCache, RedisProductsCache>();

    return services;
}
```

## API layer

### Controller pattern

```csharp
[ApiController]
[Route("api/products")]
public sealed class ProductsController(ISender sender) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<PagedResult<ProductDto>>> List(
        [FromQuery] int pageNumber = 1, [FromQuery] int pageSize = 20, CancellationToken ct = default)
    {
        var result = await sender.Send(new ListProductsQuery(pageNumber, pageSize), ct);
        return Ok(result);
    }

    [HttpPost]
    public async Task<ActionResult<ProductResponse>> Create(
        [FromBody] CreateProductRequest request, CancellationToken ct)
    {
        var id = await sender.Send(new CreateProductCommand(...), ct);
        var dto = await sender.Send(new GetProductByIdQuery(id), ct);
        return CreatedAtAction(nameof(GetById), new { id }, ToResponse(dto));
    }
}
```

### Exception middleware (RFC 9457 Problem Details)

```csharp
public sealed class ExceptionHandlingMiddleware(RequestDelegate next, ILogger<...> logger)
{
    public async Task InvokeAsync(HttpContext context)
    {
        try { await next(context); }
        catch (NotFoundException ex) { /* 404 problem+json */ }
        catch (ConflictException ex) { /* 409 problem+json */ }
        catch (ValidationException ex) { /* 400 problem+json with errors */ }
        catch (Exception ex) { /* 500 problem+json */ }
    }
}
```

## Testing patterns

### Domain unit tests (xUnit)

```csharp
[Fact]
public void Create_sets_all_properties_and_timestamps()
{
    var product = Product.Create(Sku.Create("TEST"), "Name", null, Money.Create(10m, "USD"), 5);
    product.Sku.Value.Should().Be("TEST");
    product.Price.Amount.Should().Be(10m);
}
```

### Application handler tests (xUnit + Moq)

```csharp
[Fact]
public async Task Handle_creates_product_and_returns_id()
{
    var repo = new Mock<IProductsRepository>();
    var uow = new Mock<IUnitOfWork>();
    var handler = new CreateProductCommandHandler(repo.Object, uow.Object);
    var result = await handler.Handle(new CreateProductCommand(...), CancellationToken.None);
    result.Should().NotBeEmpty();
}
```

### Integration tests (Testcontainers)

```csharp
public class SwarmDemoApiFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    private readonly MySqlContainer _mysql = new MySqlBuilder().Build();
    private readonly RedisContainer _redis = new RedisBuilder().Build();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseSetting("ConnectionStrings:Default", _mysql.GetConnectionString());
        builder.UseSetting("ConnectionStrings:Redis", _redis.GetConnectionString());
    }
}
```

## OpenAPI contract generation

```bash
dotnet swagger tofile --output contracts/api.openapi.yaml --yaml \
  bin/Release/net8.0/{Project}.Api.dll v1
```

## Commands reference

```bash
dotnet build {Solution}.slnx
dotnet test {Solution}.slnx
dotnet ef migrations add {Name} --project {Infrastructure} --startup-project {Api}
dotnet ef database update --project {Infrastructure} --startup-project {Api}
dotnet swagger tofile ...
```

## Docker

```dockerfile
FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY . .
RUN dotnet restore
RUN dotnet publish -c Release -o /app

FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS runtime
WORKDIR /app
COPY --from=build /app .
ENV ASPNETCORE_URLS=http://+:8080
ENTRYPOINT ["dotnet", "SwarmDemo.Api.dll"]
```
