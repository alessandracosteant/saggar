--!strict
type Token = { name: string, target: number }

local function valid(tokens: { Token }): boolean
	for _, t in tokens do
		if t.target < 4.5 then
			return false
		end
	end
	return true
end

export type Palette = { [string]: Token }
return valid
