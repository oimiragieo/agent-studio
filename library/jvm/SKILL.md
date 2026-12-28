---
name: jvm
description: 'Use when writing, reviewing, testing or fixing Java or Kotlin on the server: Spring Boot, Quarkus, Ktor, JPA or Hibernate, coroutines, Maven or Gradle builds, slow database pages, LazyInitializationException, or a transaction that does not roll back. Covers proxy traps, N+1 and paging, events lost on rollback, Kotlin cancellation, and cached or skipped tests.'
from: ecc/springboot-patterns, ecc/springboot-security, ecc/springboot-verification, ecc/jpa-patterns, ecc/quarkus-patterns, ecc/quarkus-verification, ecc/kotlin-coroutines-flows, ecc/java-reviewer, ecc/java-build-resolver, ecc/kotlin-reviewer, agent-studio/java-expert
---

# JVM (Java and Kotlin servers)

The annotations do less than they appear to. `@Transactional`, `@Cacheable` and `@Async` work only through a proxy, and nothing warns you when the proxy is skipped.

## Look first

- Build file: framework and its major version, Java version, Lombok, migration tool. Follow what is there. Do not move a project between Spring and Quarkus idioms.
- Spring Boot 3 needs Java 17 and `jakarta.*`. Boot 4 changes starter names, Jackson packages and test annotations. Check the installed version before you copy an example, and check that its support has not ended.
- Use the wrapper: `./mvnw` or `./gradlew`, on Windows `.\mvnw.cmd` or `.\gradlew.bat`.

## Proxies and transactions

- A call from one method to another in the same class skips the proxy. No transaction, cache or async happens, and no error appears. Move the method to another bean.
- Private and final methods are skipped too. Kotlin classes are final: the Spring and JPA compiler plugins must be on, and before Kotlin 2.3.20 entities also need `allOpen`.
- Spring rolls back on unchecked exceptions only. A checked exception commits. Set `rollbackFor` or throw unchecked. An exception you catch inside commits as well.
- An error or audit row saved in the same transaction and followed by a `throw` is rolled back with it. Several published examples do this. Write it in a separate transaction (`REQUIRES_NEW` in another bean).
- A message or email sent inside the transaction goes out even if the commit fails, and the consumer may look before the row exists. Use an outbox table, or an after-commit listener if a rare loss is acceptable. Ask which.
- Do not call a remote service while a transaction is open: it holds a database connection for as long as the other side is slow.

## JPA and Hibernate

- `GenerationType.IDENTITY` switches off insert batching, whatever `jdbc.batch_size` says. For bulk inserts use a sequence with an allocation size, or plain JDBC.
- `@ManyToOne` and `@OneToOne` are eager by default. Set `LAZY`, and fetch per query with `join fetch`, an entity graph or a projection.
- Before Hibernate 7.4, `join fetch` of a collection together with paging loads every matching row and pages in memory. The only sign is a log warning. Page the IDs first, then fetch those rows. Set `hibernate.query.fail_on_pagination_over_collection_fetch=true` to turn it into an error.
- Spring keeps the session open during JSON writing (`spring.jpa.open-in-view=true` by default). It hides N+1 queries. Set it to false in new projects and return DTOs. In an old project this brings out `LazyInitializationException`, so do it as its own change. Do not cure that exception with `EAGER`.
- Never put Lombok `@Data` or a Kotlin `data class` on an entity: `equals` and `toString` walk lazy relations, and the hash changes after saving.
- `@Modifying` queries bypass loaded entities. Use `clearAutomatically = true` or you read stale values.
- Put `@Version` on rows two people can edit.
- `PageRequest.of(page, size)` with `size` from the request is unlimited. Cap it.
- Pool size times instances must stay under the database limit. More connections rarely help.
- Hibernate must not change the production schema: `ddl-auto=validate` plus Flyway or Liquibase. Never edit a migration that has run anywhere: the checksum fails on the next deploy. Add a new one.

## Web and security

- An `@ExceptionHandler(Exception.class)` turns wrong-method, bad-body and not-found errors into 500. Extend `ResponseEntityExceptionHandler`, and log the unknown ones: a tidy 500 without a log hides the bug.
- For JWT use the framework's resource server support, not a hand-written filter. A filter declared as a `@Component` is also registered outside the security chain.
- `hasRole("ADMIN")` looks for `ROLE_ADMIN`. Use `hasAuthority` for raw names. `@PreAuthorize` is ignored without `@EnableMethodSecurity`.
- Role checks do not stop user A from reading order 7 of user B. Put the owner in the query.
- Turn CSRF off only when no cookie authenticates the request.
- Limits kept in a `ConcurrentHashMap` grow forever and count per instance. Limit at the gateway or in a shared store.
- Do not expose actuator endpoints beyond `health` to the internet. `heapdump` leaks secrets, and `env` can.

## Threads

- Boot's default `@Async` pool has 8 threads and an unbounded queue. Under load tasks wait in memory and vanish on restart. Set the queue size and what happens when it is full.
- Exceptions in `void` async methods only reach the log. Return a `CompletableFuture` if the caller must know.
- Virtual threads (Java 21) help blocking calls, not CPU work. The database pool becomes the limit. Before Java 24, waiting inside `synchronized` pins the carrier thread: look for it in drivers and libraries before you switch.
- Two instances run a `@Scheduled` job twice. Use a lock in the database.
- Quarkus: blocking calls in a method that returns `Uni` or is marked non-blocking stall the event loop. Some settings are fixed at build time, so changing them at start has no effect: the configuration reference marks them.

## Kotlin

- `catch (e: Exception)` and `runCatching` around a suspend call swallow `CancellationException`, and the coroutine keeps running after cancel. Rethrow it. `withTimeout` throws a subclass of it: use `withTimeoutOrNull` for an expected timeout.
- `.catch { emit(emptyList()) }` at the end of a search flow stops the flow. After one network error search is dead. Handle the error inside `flatMapLatest`.
- JDBC inside a coroutine still blocks. Wrap it in `withContext(Dispatchers.IO)`. With thread-bound transactions, do not switch dispatcher inside the transaction.
- Validation on constructor properties: write `@field:NotBlank`. Without `@field:` it may land on the parameter and never run. Test one invalid body.
- Values from Java have no null check. Give them an explicit nullable type at the border.

## Build errors

- `NoSuchMethodError` or `ClassNotFoundException` at run time is a version conflict. Use `./mvnw dependency:tree -Dverbose` or `./gradlew dependencyInsight --dependency name --configuration runtimeClasspath`. Remove your own version numbers for anything the framework's BOM manages.
- Bean cycle: split the class. `@Lazy` hides it.
- Lombok with MapStruct needs `lombok-mapstruct-binding`, or the mappers come out empty.

## Prove it

- Maven: `./mvnw verify`, not `test`. Classes named `*IT` run only when the Failsafe plugin is bound.
- Gradle: `./gradlew check`. `UP-TO-DATE` and `FROM-CACHE` mean nothing ran. Force it with `./gradlew cleanTest test --no-build-cache`.
- `@Testcontainers(disabledWithoutDocker = true)` skips silently when Docker is off, and the build cache can bring back that skipped result later. Count tests and skips in `build/test-results` or `target/surefire-reports`.
- H2 accepts what PostgreSQL rejects. Test queries and migrations on the real engine.
- A test marked `@Transactional` rolls back, so it hides constraint errors, missing transactions and lazy loading failures. Call `flush()` and `clear()`, and keep one test per flow without it.
- Turn on SQL logging, load a list of 1 row and of 20 rows, and compare the number of queries. It must not grow.
- Send an invalid body, another user's ID and an unknown path. Expect 400, 403 or 404, and 404.
- A native image needs its own test run: reflection works on the JVM and fails there.
