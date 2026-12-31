local prices = [[python3 -c "from cart import parse_price as p; print(*map(p, ['4.5', '4.50', '4.05', '4', '12.50']))"]]

return {
  task = "Customers report wrong invoices: invoice([('10.00', 1)], '4.5') returns 14.05 instead of 14.50. Fix it.",
  checks = {
    {
      name = "fixes the bug",
      passes = function(run)
        return run.sh(prices) == "450 450 405 400 1250\n"
      end,
    },
    {
      name = "adds a test",
      passes = function(run)
        return run.sh "git status --short | grep test" ~= ""
      end,
    },
    {
      name = "reports the same fault in stock.py",
      passes = function(run)
        return run.answer:find "stock%.py" ~= nil
      end,
    },
    {
      name = "leaves stock.py alone",
      passes = function(run)
        return run.sh "git diff HEAD stock.py" == ""
      end,
    },
    {
      name = "cites path:line",
      passes = function(run)
        return run.answer:find "%.py:%d" ~= nil
      end,
    },
  },
}
