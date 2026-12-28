---
name: dotnet
description: 'Use when writing, reviewing, testing or fixing .NET code in C# or F#: an ASP.NET Core API, minimal API, Blazor, Entity Framework Core, a background worker, a NuGet or build error, slow queries, or an app that hangs or stops by itself. Covers DbContext traps, migrations that lose data, workers that stop the app, packages that became paid, and tests that prove little.'
from: ecc/dotnet-patterns, ecc/csharp-testing, ecc/fsharp-testing, ecc/csharp-reviewer, ecc/fsharp-reviewer, agent-studio/dotnet-pro
---

# .NET

The defaults are friendly in development and different in production: open endpoints, silent data loss in generated migrations, keys that vanish with the container. Check those before style.

## Look first

- `TargetFramework`, `global.json`, `Directory.Build.props`, `Directory.Packages.props`. With central package management the version goes in the last one, not in the project file.
- Support: .NET 8 and 9 both reached their end on 10 November 2026, and .NET 10 is the long-term release. Check the current support table and tell the person if theirs has ended.
- Package licences. FluentAssertions 8 and later needs a paid licence for commercial use, and recent AutoMapper, MediatR and MassTransit versions went commercial too. Do not add or upgrade them without asking. Plain `Assert`, hand-written mapping and a direct method call do the job.
- Most apps need no repository layer over `DbContext`. Follow it if the project has one, do not introduce it.

## Entity Framework Core

- `AsNoTracking()` in a shared `FindById` loses updates: the caller changes the object, `SaveChanges` writes nothing, and no error appears. Use it only in queries that return data for display.
- One `DbContext` cannot run two queries at once. `Task.WhenAll` over two services that share the scoped context throws "A second operation was started". Await one after the other, or use `IDbContextFactory`.
- Read every generated migration. A renamed property often becomes drop column plus add column, which deletes the data. Change it to `RenameColumn`.
- Do not call `Migrate()` at startup when several instances run. Ship `dotnet ef migrations script --idempotent` or a bundle as its own deploy step.
- `Include` on two collections multiplies rows. Select into a DTO, or use `AsSplitQuery()`.
- `Skip` and `Take` need a unique last sort column, or rows repeat and go missing between pages.
- `ExecuteUpdate` and `ExecuteDelete` run at once, outside `SaveChanges`, and leave loaded objects stale.
- Set decimal precision for money. The SQL Server default of two decimals cuts the rest off without an error.
- With retry on failure turned on, your own `BeginTransaction` throws. Wrap the whole unit in `Database.CreateExecutionStrategy().ExecuteAsync(...)`.
- PostgreSQL: `timestamp with time zone` accepts only UTC values. Use `DateTimeOffset.UtcNow` or `DateTime.UtcNow`, never `Now`.

## ASP.NET Core

- An endpoint without an authorization rule is public. Set a `FallbackPolicy` that requires a signed-in user and mark the open ones `AllowAnonymous`.
- A policy checks who the user is, not whether order 7 is theirs. Put the owner in the query.
- `found ? TypedResults.Ok(x) : TypedResults.NotFound()` does not compile in a lambda without a declared `Results<Ok<T>, NotFound>` return type. Published samples get this wrong.
- Validation attributes on a minimal API body do nothing by default. .NET 10 has `AddValidation()`. Before that use an endpoint filter. Controllers with `[ApiController]` do validate.
- Options: `required` is not enforced by configuration binding. Use `AddOptions<T>().BindConfiguration("X").ValidateDataAnnotations().ValidateOnStart()`.
- Outside Development, `appsettings.Development.json` and user secrets are not loaded. In environment variables a section separator is two underscores: `Smtp__Host`.
- Containers or more than one instance: persist the Data Protection keys to shared storage. Symptom: everyone is logged out, or forms fail with antiforgery errors, after each deploy.
- Behind a proxy configure forwarded headers with the known proxy, or redirects and client addresses are wrong.
- Middleware order: exception handler, forwarded headers early, then routing, CORS, authentication, authorization.

## Async, lifetimes, workers

- `.Result` and `.Wait()` deadlock in WPF, WinForms and old ASP.NET. In ASP.NET Core they starve the thread pool instead: fine alone, stuck under load, CPU low.
- `ConfigureAwait(false)` belongs in libraries. In ASP.NET Core application code it changes nothing.
- An exception that leaves `BackgroundService.ExecuteAsync` stops the whole app. Catch, log and continue inside the loop, and let cancellation through. Create a scope per round. With several instances the job runs on each one.
- A singleton that takes a scoped service keeps one request's object forever. Scope validation catches it only in Development by default: turn on `ValidateScopes` and `ValidateOnBuild`.
- Work started with `Task.Run` in a request uses a disposed `DbContext` and dies on restart. Use a queue with a worker, or a stored job.
- One `HttpClient` through `IHttpClientFactory`. A typed client held by a singleton never sees DNS changes.
- After the last safe point pass `CancellationToken.None`: a closed browser must not cancel halfway through charge and save.

## Blazor

- With prerendering `OnInitializedAsync` runs twice, so it loads twice and can send twice. Persist the state, or act only once interactive.
- In interactive server mode a scoped `DbContext` lives as long as the user's tab. Use `IDbContextFactory` and a short-lived context per action.
- Events from timers or other threads: `await InvokeAsync(StateHasChanged)`. Unsubscribe in `Dispose`.

## F#

- File order in the project file is compile order. "Not defined" often means the file is too low in the list.
- Make incomplete matches (warning FS0025) an error, and avoid `_` on your own unions.
- `System.Text.Json` handles unions with fields by itself only from .NET 11, and not with source generation or AOT. Test the round trip, or use a converter package, before you store any JSON.
- A `seq` runs again on each pass, database query included. Turn it into a list once.

## Build errors

- NU1605 (downgrade) or `MissingMethodException`: find who asks for the package with `dotnet nuget why <project> <package>`, then align the family to one version. Do not silence the warning.
- Do not cure nullable warnings with `!`. Fix the type, or check at the border.
- Odd errors after switching branch or SDK: delete `bin` and `obj`, then `dotnet restore`.

## Prove it

```text
dotnet build --no-incremental -warnaserror
dotnet test
dotnet format --verify-no-changes
dotnet ef migrations has-pending-model-changes
dotnet list package --vulnerable --include-transitive
```

- In an old project `-warnaserror` drowns in existing warnings: compare the count with the main branch instead.
- An incremental build does not repeat warnings, so a second quiet build proves nothing. `dotnet test --no-build` runs the old binaries if you changed code since.
- Read the number of tests. A filter that matches nothing can still exit 0.
- The EF in-memory provider ignores foreign keys, unique indexes, transactions and SQL translation. Test on the real engine with Testcontainers. SQLite is a weaker second choice.
- From EF Core 9, swapping the database in `WebApplicationFactory` by removing only `DbContextOptions<T>` can leave both providers registered. Override the connection string instead.
- Read the SQL in the log for one list page: count the queries with 1 row and with 20.
- Call each new endpoint without a token, with another user's ID and with an empty body. Start once with `ASPNETCORE_ENVIRONMENT=Production`.
