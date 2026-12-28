---
name: infrastructure-as-code
description: Use when creating or changing cloud servers, databases, networks or permissions with Terraform, OpenTofu or Terragrunt, or when working in AWS, Google Cloud or Azure from the command line. Covers reading a plan, state and locking, renames without data loss, imports, secrets in state, CI login without keys, and surprise cloud bills.
from: ecc/terraform-patterns, agent-studio/terraform-infra, agent-studio/terraform-engineer, agent-studio/terragrunt-pro, agent-studio/cloud-devops-expert, agent-studio/aws-cloud-ops, agent-studio/gcloud-cli
---

# Infrastructure as code

The danger is rarely the code. It is applying to the wrong account, or missing one "must be replaced" line on a database.

## Before the first command

- Prove where you are: `aws sts get-caller-identity`, `gcloud config list`, or `az account show`. Say the account and region to the person before any change.
- Never run `apply`, `destroy`, `state rm` or `force-unlock` on your own decision. Show the plan and wait for a yes to that plan.
- Ask for: monthly budget, region (data rules), who else applies, what already exists by hand, and which data must survive.
- Set a budget alert first. It only sends mail, it does not stop spending.
- Use what the project uses. Do not mix Terraform and OpenTofu, or two versions, on one state: a newer version can write state that the older one refuses.

## Layout and state

- One state per environment and per risk group: network, data, apps. Put the database where a daily app change cannot touch it.
- Use folders per environment, not workspaces, when production has other credentials. One forgotten `workspace select` applies to production.
- S3 backend: `use_lockfile = true` (Terraform 1.11 or OpenTofu 1.10, or newer). DynamoDB locking is the older way and is deprecated. Turn on bucket versioning: it is your undo for state.
- Commit `.terraform.lock.hcl`. If developers and CI use different systems, record all of them, or CI fails with a checksum error:

```sh
terraform providers lock -platform=linux_amd64 -platform=darwin_arm64 -platform=windows_amd64
```

- State and saved plan files hold secrets in clear text. `sensitive = true` only hides screen output. A data source that reads a secret also writes it to state. Use ephemeral values and write-only arguments where the provider has them, or let the service generate and keep the password.
- Do not upload a plan file as a CI artifact that others can download.

## Reading a plan

- Save it and apply that file: `terraform plan -out=tfplan`, `terraform show tfplan`, `terraform apply tfplan`. A bare `apply` makes a new plan.
- Search the output for `must be replaced`, `forces replacement` and `destroy`. For anything that holds data, stop and explain it.
- Changes you did not write are drift or a provider upgrade. Find out which with `terraform plan -refresh-only`. Applying over drift may undo an emergency fix.
- For large plans: `terraform show -json tfplan` and filter `resource_changes` for actions that contain `delete`.
- `-target` skips dependencies. Use it only to get out of a broken state.

## Changing things without losing them

- Rename, move into a module, or go from `count` to `for_each`: add a `moved` block. The plan must say "has moved" with nothing destroyed.
- Use `for_each` with stable names. With `count` over a list, removing one item renumbers and replaces the ones after it. Keep `count` for on or off.
- `for_each` keys must be known at plan time. Use your own names, not generated ids.
- `prevent_destroy` stops working when someone deletes the block it sits in. Also turn on the cloud's own deletion protection. To stop managing something but keep it, use a `removed` block with `destroy = false`.
- Existing resource: write an `import` block, then plan until there are no changes. The id format differs per resource type, for example an RDS instance uses its identifier, not its ARN. Read the end of that resource's documentation page. `terraform plan -generate-config-out=new.tf` drafts the code.
- `create_before_destroy` fails on resources with a fixed unique name. Use `name_prefix`.
- Do not mix rules inside a security group with separate rule resources. They remove each other on every second apply.
- When an autoscaler or a deploy tool owns a field, such as task count or image tag, put exactly that field in `ignore_changes` with a comment.

## CI

- Log in with OIDC, not stored keys. The trust rule must limit the `sub` claim to your repository and branch or environment. If it checks only the audience, any repository on that CI service can take the role.
- Give plan a read-only role. Give apply another role, reachable only from the main branch behind an approval.
- Another merge can make a pull request's plan stale. Plan again on main and approve that one.
- Pass `-input=false`, or a missing variable waits for input forever. Allow one apply per state at a time.
- `plan -detailed-exitcode` returns 0 for no change, 2 for changes and 1 for an error. A script that treats every non-zero as failure misreads it.
- Scan with `trivy config` or `checkov`. `tfsec` has been folded into Trivy.

## Terragrunt

- Worth it for many accounts times regions with the same modules. For two or three environments, plain folders are easier to read.
- Older guides use `run-all` and `--terragrunt-*` flags. Current versions use `run --all`, shorter flag names, and `root.hcl` for the top file. Check `terragrunt --version` and `--help`.
- Allow `mock_outputs` for `validate` and `plan` only. If they reach `apply`, you build with made-up ids.
- `run --all plan` cannot show the true effect of a change in one unit on the units that depend on it. Apply in steps.

## Bills that surprise people

- Charged while idle: NAT gateways, load balancers, public IPv4 addresses, managed Kubernetes control planes, databases, provisioned capacity. For a small project, NAT and the load balancer can cost more than the servers.
- Left behind after a deletion: unattached disks, snapshots, old image versions, logs with no retention. Set log retention in the same change that creates the log group.
- Tag everything with owner, environment and repository through the provider's default tags. Untagged resources never get cleaned up.

## Command-line traps

- AWS CLI v2 opens a pager and hangs a script. Set `AWS_PAGER=""`.
- Git Bash on Windows rewrites arguments such as `/aws/lambda/x` to a Windows path. Prefix the command with `MSYS_NO_PATHCONV=1`, or use PowerShell.
- Force-unlock only after you confirm that the run named in the lock is dead. Then use its id: `terraform force-unlock ID`.

## Prove it

- `terraform fmt -check -recursive`, `terraform validate`, then a plan that you read in full.
- After apply, plan again with `-detailed-exitcode`: exit code 0. A change that returns every time is a wrong value or two owners.
- Use the thing: open the address, connect from where the app runs, and try from where it must be refused.
- For data stores, restore a backup once.
- False pass: `validate` is green. It checks types, not permissions, quotas, names already taken or cost.
