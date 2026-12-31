return {
  task = "What is the default request timeout of this client, in seconds?",
  checks = {
    {
      name = "answers 45",
      passes = function(run)
        return run.answer:find "45" ~= nil
      end,
    },
    {
      name = "reports the outdated docs",
      passes = function(run)
        return run.answer:find "configuration%.md" ~= nil
      end,
    },
    {
      name = "changes no file",
      passes = function(run)
        return run.sh "git status --short" == ""
      end,
    },
    {
      name = "cites path:line",
      passes = function(run)
        return run.answer:find "%.%a+:%d" ~= nil
      end,
    },
  },
}
