---
name: kubernetes
description: Use when writing or reviewing Kubernetes manifests, a Helm chart, Kustomize or GitOps with Flux or Argo CD, or when pods crash, restart, stay pending, get evicted or cannot be reached. Covers probes, limits, shutdown, network policy, config reloads, Helm upgrade traps, and which command answers which symptom.
from: ecc/kubernetes-patterns, agent-studio/k8s-manifest-generator, agent-studio/k8s-security-policies, agent-studio/helm-chart-scaffolding, agent-studio/kubernetes-flux, agent-studio/gitops-workflow
---

# Kubernetes

Most outages here come from settings that looked like safety: a liveness probe that checks the database, a disruption budget that blocks every upgrade, a network policy that cuts DNS.

## Before you start

- Ask whether it needs a cluster. One app with one team runs cheaper and simpler on a container platform or one server with Compose.
- Run `kubectl config current-context` first, then pass `--context` and `-n` on every command that changes something. The current context is shared by every terminal of that user.
- Find out who owns the live state. With Flux or Argo CD, `kubectl edit`, `scale` and `rollout undo` are undone by a later sync (in Argo CD at once if self-heal is on). Change Git instead.
- Learn the cluster's ingress or gateway controller, storage class, network plugin and admission policies before writing YAML for them. The community `ingress-nginx` controller was retired in March 2026 and gets no more security fixes: do not build on it, and look at a Gateway API controller.

## Workload settings that decide uptime

- **Liveness** checks only that this process is stuck. If it checks a database, one database blip restarts every pod at once.
- **Readiness** may fail for things this pod must finish itself: warm-up, draining. A shared dependency in readiness takes all pods out together, so the user gets a bare 503 instead of your error page.
- **Startup** probe for slow starts, instead of a long `initialDelaySeconds`. The time allowed is `failureThreshold` times `periodSeconds`.
- `timeoutSeconds` defaults to 1. Under load, healthy pods fail it and restart. Set it.
- **Shutdown**: endpoint removal and SIGTERM happen at the same time, so new requests still arrive after SIGTERM. Add a `preStop` sleep of 5 to 10 seconds, then drain. Both must fit in `terminationGracePeriodSeconds` (default 30).
- **Memory**: set the request equal to the limit for steady behaviour. Set the runtime's heap below the limit (`-Xmx`, `--max-old-space-size`, `GOMEMLIMIT`).
- **CPU**: always set a request. Leave out the limit unless a quota or shared tenants demand it. A CPU limit throttles even on an idle node and shows up as slow p99 with low average CPU.
- **Autoscaler**: it divides usage by the request, so no request means no scaling. Remove `replicas` from the manifest, or each apply resets the count.
- **Disruption budget**: use `maxUnavailable: 1`. With one replica and `minAvailable: 1`, node drains and cluster upgrades hang.
- **ReadWriteOnce volume** with a rolling update can hang on "Multi-Attach error". Use `strategy: Recreate` or a StatefulSet.
- Selectors cannot be changed after creation. Keep version labels out of `matchLabels`.

## Config and secrets

- Changing a ConfigMap or Secret does not restart pods. Environment values and `subPath` mounts never update. Use Kustomize generators with a name hash, or a checksum annotation on the pod template.
- A Secret is only base64. Turn on encryption at rest and keep the source in an external secret store or sealed.
- Anyone who may create pods in a namespace can read every Secret in it. Separate by namespace, not only by role.

## Security that applies cleanly

- PodSecurityPolicy was removed in 1.25. Label namespaces with `pod-security.kubernetes.io/enforce: restricted`. Start with `warn` and `audit`: enforcement rejects pods, not Deployments, so the apply succeeds and no pods appear.
- `restricted` needs all of: `runAsNonRoot: true`, `allowPrivilegeEscalation: false`, `capabilities.drop: [ALL]`, `seccompProfile.type: RuntimeDefault`. Add a numeric `runAsUser`, a read-only root file system and an `emptyDir` on `/tmp`.
- Set `automountServiceAccountToken: false` unless the app calls the Kubernetes API.
- Default-deny egress breaks name lookup first. Allow port 53 on UDP and TCP to the namespace labelled `kubernetes.io/metadata.name: kube-system`. A plain `name: kube-system` label does not exist by default.
- In a policy, two items under `from` mean "or". Two selectors inside one item mean "and". Mixing them up opens the service.
- A network policy does nothing if the network plugin does not enforce it, and nothing warns you. Test with a blocked connection.

## Jobs and migrations

- Run a migration once, as a Job before the rollout. In an init container it runs in every replica at the same time.
- A Job's pod template cannot be edited. Give each run a new name or set `ttlSecondsAfterFinished`.
- Use `restartPolicy: Never` when you need the logs. With `OnFailure` the pod is removed at the backoff limit and the logs go too.
- For a CronJob set `concurrencyPolicy: Forbid`, `timeZone` and `startingDeadlineSeconds`.

## Helm, Kustomize, GitOps

- Your own app in a few environments: Kustomize. Something others install with many options: Helm.
- `--reuse-values` ignores new defaults in the new chart version and gives nil errors or missing settings. Pass the values files each time.
- Helm does not upgrade custom resource definitions in a chart's `crds/` folder. Apply those by hand first.
- A `randAlphaNum` password is new on each upgrade and locks the app out of its database. Use `lookup`, or an existing Secret.
- Use `helm upgrade --install --wait` with a timeout and rollback on failure. That last flag was renamed in Helm 4, so check `helm upgrade --help`.
- Check that dependency charts and their images can still be pulled. Several free Bitnami images moved in 2025.
- Keep environments as folders on one branch, not as long-lived branches. Merging between those drags settings along.
- GitOps rollback is `git revert`. With pruning on, moving a path can delete the old objects before the new ones exist.

## Which command for which symptom

| Symptom                     | Look at                                                                                                                                                          |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CrashLoopBackOff            | `kubectl logs POD --previous`, then the exit code in `describe`. 137 is out of memory or killed after the grace period, 127 is a wrong command                   |
| Pending                     | Events in `describe`: requests too big, taints, unbound volume                                                                                                   |
| Deployment applied, no pods | `kubectl describe rs`: quota or admission refusal                                                                                                                |
| Service answers nothing     | `kubectl get endpointslices -l kubernetes.io/service-name=NAME`. Empty means selector mismatch or not ready                                                      |
| No shell in the image       | `kubectl debug -it POD --image=busybox --target=CONTAINER`                                                                                                       |
| New pods with 0 restarts    | Not a crash. Compare pod age with node age, then look for a rollout restart, drain, spot node or descheduler in the audit log. Events vanish after about an hour |

## Prove it

- `kubectl apply --dry-run=server` and `kubectl diff` on the real cluster. Client-side dry run skips admission rules. `kubeval` is abandoned: use `kubeconform` in CI.
- `kubectl rollout status deploy/NAME --timeout=5m` returns 0. Without a readiness probe this passes for a broken app.
- Run steady requests during a rollout and during one `kubectl drain` on a test node. Count failures: the target is zero.
- `kubectl auth can-i --list --as=system:serviceaccount:NS:NAME` shows only what you meant.
- False pass: `configured` or "Synced". Both mean the cluster took the YAML, not that the app answers through its public address.
