package palette

import "fmt"

// Token is a semantic color specification.
type Token struct {
	Name   string
	Target float64
}

func (t Token) String() string {
	return fmt.Sprintf("%s ≥ %.1f:1", t.Name, t.Target)
}

const MinContrast = 4.5

func Valid(ts []Token) bool {
	for _, t := range ts {
		if t.Target < MinContrast {
			return false
		}
	}
	return true
}
