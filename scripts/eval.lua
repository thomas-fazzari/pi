#!/usr/bin/env -S nvim -l
--MISE description="Compares APPEND_SYSTEM.md with another version of it on the tasks in evals/"
--USAGE flag "--against <rev>" help="Git revision to compare with, the index by default" default=""
--USAGE arg "[runs]" help="Runs of each task with each version" default="4"

local rev = os.getenv "usage_against" or ""
local runs = assert(tonumber(os.getenv "usage_runs" or "4"), "runs must be a number")
local root = assert(vim.uv.fs_mkdtemp(vim.fs.joinpath(assert(vim.uv.os_tmpdir()), "pi-eval-XXXXXX")))

local function sh(command, cwd)
  return vim.system({ "sh", "-c", command }, { cwd = cwd, text = true }):wait().stdout
end

local function write(path, text)
  local file = assert(io.open(path, "w"))
  file:write(text)
  file:close()
end

--- Copies Pi's configuration with another prompt.
local function configure(name, prompt)
  local dir = vim.fs.joinpath(root, name)
  vim.fn.mkdir(dir)
  write(vim.fs.joinpath(dir, "APPEND_SYSTEM.md"), prompt)
  -- `ln` skips the prompt, which exists.
  sh("ln -s ~/.pi/agent/* .", dir)
  return { name = name, dir = dir, results = {} }
end

local function start(case, version, number)
  local cwd = vim.fs.joinpath(root, ("%s-%s-%d"):format(case.name, version.name, number))
  vim.system({ "cp", "-R", vim.fs.joinpath("evals", case.name, "files"), cwd }):wait()
  sh("git init -q && git add . && git -c user.name=eval -c user.email=eval commit -qm base", cwd)
  local process = vim.system(
    { "pi", "-p", "--no-session", "--mode", "json", case.task },
    { cwd = cwd, env = { PI_CODING_AGENT_DIR = version.dir }, text = true }
  )
  return { case = case, version = version, cwd = cwd, process = process }
end

--- Waits for a run and returns what the checks read.
local function finish(run)
  local answer, cost = "", 0
  for line in vim.gsplit(run.process:wait().stdout, "\n", { trimempty = true }) do
    local event = vim.json.decode(line)
    if event.type == "message_end" and event.message.role == "assistant" then
      local last = event.message.content[#event.message.content]
      answer = last and last.text or ""
      cost = cost + event.message.usage.cost.total
    end
  end
  assert(answer ~= "", "no answer in " .. run.cwd)
  write(run.cwd .. ".md", answer)
  return {
    answer = answer,
    cost = cost,
    sh = function(command)
      return sh(command, run.cwd)
    end,
  }
end

local old = sh(("git show '%s:APPEND_SYSTEM.md'"):format(rev))
local new = vim.fn.readblob "APPEND_SYSTEM.md"
assert(old ~= "", "no APPEND_SYSTEM.md to compare with")
local versions = { configure("new", new) }
if old ~= new then
  table.insert(versions, 1, configure("old", old))
end

local cases = {}
for name, type in vim.fs.dir "evals" do
  if type == "directory" then
    local case = dofile(vim.fs.joinpath("evals", name, "case.lua"))
    case.name = name
    table.insert(cases, case)
  end
end

for number = 1, runs do
  local started = {}
  for _, case in ipairs(cases) do
    for _, version in ipairs(versions) do
      version.results[case.name] = version.results[case.name] or {}
      table.insert(started, start(case, version, number))
    end
  end
  for _, run in ipairs(started) do
    table.insert(run.version.results[run.case.name], finish(run))
  end
end

for _, case in ipairs(cases) do
  local function row(label, cell)
    local cells = vim.tbl_map(function(version)
      return ("%10s"):format(cell(version.results[case.name], version))
    end, versions)
    print(("%-40s"):format(label) .. table.concat(cells))
  end

  print()
  row(case.name, function(_, version)
    return version.name
  end)
  for _, check in ipairs(case.checks) do
    row("  " .. check.name, function(results)
      return #vim.tbl_filter(check.passes, results) .. "/" .. runs
    end)
  end
  row("  mean cost", function(results)
    local total = vim.iter(results):fold(0.0, function(sum, result)
      return sum + result.cost
    end)
    return ("$%.4f"):format(total / runs)
  end)
end
print("\nAnswers and changed files: " .. root)
