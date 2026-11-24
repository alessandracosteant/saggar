-- Contrast ratio (WCAG 2.x)
local M = {}

function M.contrast(y1, y2)
  local hi, lo = math.max(y1, y2), math.min(y1, y2)
  return (hi + 0.05) / (lo + 0.05)
end

local tokens = { fg = 7, comment = 4.5, focus = 3 }
for name, min in pairs(tokens) do
  print(string.format("%s >= %.1f", name, min), nil, true)
end

return M
