# LEARNING — il colore, spiegato costruendo Saggar

Diario di studio. Per ogni concetto: **intuizione → formula → esempio con i nostri colori → test
che lo verifica**. I numeri sono calcolati dal codice, non scritti a mano. La versione rigorosa,
in inglese e con le fonti, è [docs/math.md](docs/math.md).

---

## 1. Linearizzazione sRGB

**Intuizione.** Un hex non misura "quanta luce" emette un pixel, ma un valore _compresso_ (gamma).
Lo schermo spende più livelli sui toni scuri perché l'occhio lì è più sensibile. Per sommare o
mescolare la luce bisogna prima "scompattare": è la linearizzazione. Il grigio `#808080` sembra
a metà strada, ma emette solo circa il 21% della luce del bianco.

**Formula.** $c_\text{lin} = c/12.92$ se $c \le 0.04045$, altrimenti $((c+0.055)/1.055)^{2.4}$.
L'inversa serve per tornare all'hex.

**Esempio.** Clay `#D97757` = (217, 119, 87)/255 = (0.851, 0.467, 0.341) codificato →
(0.694, 0.185, 0.095) lineare. Il verde "pesa" molto meno di quanto suggerisca il suo 119.

**Test.** `test/engine/srgb.test.ts`: valori noti (0.5 → 0.2140) e andata/ritorno su tutti i 256
livelli.

## 2. Luminanza relativa e rapporto di contrasto (WCAG)

**Intuizione.** Non tutti i canali sono "luminosi" allo stesso modo: l'occhio è molto più
sensibile al verde che al blu. La luminanza Y è una media pesata della luce _lineare_, e il
contrasto confronta due luminanze. Il +0.05 modella la luce ambiente riflessa dallo schermo, che
impedisce al nero di essere davvero zero.

**Formula.** $Y = 0.2126R + 0.7152G + 0.0722B$ (sui valori lineari);
$\text{CR} = (Y_\text{chiaro}+0.05)/(Y_\text{scuro}+0.05)$, da 1 (uguali) a 21 (bianco su nero).

**Esempio.** Y(clay) = 0.286, Y(ivory) = 0.947, Y(slate) = 0.007.
Clay su ivory: (0.947+0.05)/(0.286+0.05) = **2.96**, quindi non basta per il testo (serve 4.5).
Clay su slate: **5.90**, che va bene.

**Test.** `test/engine/contrast.test.ts`: 21:1 bianco/nero, simmetria, i numeri qui sopra e il
fatto che la vecchia soglia WCAG (0.03928) e quella sRGB (0.04045) diano risultati identici su
tutti gli hex.

## 3. OKLab e OKLCH

**Intuizione.** In RGB, "più scuro" o "più saturo" non corrispondono a ciò che vediamo. OKLab è
uno spazio _percettivo_: L è la chiarezza percepita, a è l'asse verde↔rosso, b è l'asse
blu↔giallo. OKLCH è lo stesso spazio in coordinate polari: L chiarezza, C saturazione (croma),
h tinta in gradi. Così possiamo dire "stessa tinta, solo più scura" e ottenere davvero quello.

**Formula.** RGB lineare → (matrice $M_1$) → coni l, m, s → radice cubica → (matrice $M_2$) → L, a, b.
Poi $C = \sqrt{a^2+b^2}$, $h = \operatorname{atan2}(b, a)$.

**Esempio.** Clay → OKLab (0.672, 0.102, 0.082) → OKLCH (L 0.672, C 0.131, h 38.8°).
I neutri hanno croma quasi zero ma tinta ~95°, un giallo-oliva: è questo che li rende "caldi".

**Test.** `test/engine/oklab.test.ts`: i valori di riferimento della Fase 0, il confronto con
culori (una libreria indipendente usata solo come "oracolo") e l'andata/ritorno con errore
< 1/255 (in pratica ~2·10⁻⁶).

## 4. Gamut mapping

**Intuizione.** OKLCH può descrivere colori che lo schermo non sa mostrare: un ocra molto saturo
e scuro, per esempio, richiederebbe un canale blu _negativo_. Lo schermo è una scatola
(i canali stanno tra 0 e 1). Per rientrare nella scatola teniamo ferme chiarezza e tinta, che
contano per il contrasto e per l'identità del colore, e sacrifichiamo un po' di saturazione.

**Formula.** Bisezione su C: se (L, C, h) è fuori gamut, cerca il C più grande in [0, C] per
cui il colore rientra (è il cuore dell'algoritmo CSS Color 4).

**Esempio.** Ocra (L 0.561, C 0.12, h 75°) → RGB lineare (0.338, 0.140, **−0.0017**): fuori.
Il massimo possibile è C = 0.118 → `#9D6900`. È per questo che nella tabella delle fasce
l'ocra del tema chiaro risulta "EMPTY".

**Test.** `test/engine/gamut.test.ts`: dopo la mappatura L e h restano identici, C non aumenta
mai, il colore è dentro la scatola, e i C validi lungo ogni raggio formano un unico intervallo
(senza questo la bisezione non funzionerebbe).

## 5. Bisezione, e perché converge

**Intuizione.** È il gioco "pensa un numero tra 1 e 100": a ogni domanda dimezzi l'intervallo.
Qui chiediamo "con L = 0.5 il contrasto basta?" e teniamo la metà giusta. Funziona solo se
il contrasto cambia _sempre nello stesso verso_ al crescere di L (monotonia). Altrimenti
potrebbero esserci più risposte, e la bisezione ne troverebbe una a caso.

**Formula.** Invariante: $f(\text{pass}) \ge T > f(\text{fail})$. Dopo n passi l'errore è al
massimo $(b-a)/2^n$; con 60 passi è circa 10⁻¹⁸.

**Esempio.** Clay su ivory, T = 4.5: L = 0.510 → 5.79 ✓, 0.755 → 2.18 ✗, 0.633 → 3.47 ✗,
0.571 → 4.46 ✗, 0.541 → 5.08 ✓, … → **L\* = 0.5691**.

**Perché "testiamo" la monotonia invece di dimostrarla.** La luminanza è una combinazione dei tre
coni con segni misti ($Y = -0.04\,l + 1.11\,m - 0.07\,s$). Vicino al grigio cresce sicuramente
con L, ma per colori molto saturi non è garantito. In più il gamut mapping cambia C mentre L si
muove. Il test ha trovato davvero un problema: vicino al nero (L < 0.02) la luminanza oscillava
di 10⁻⁹ per effetto della tolleranza numerica. Per questo la ricerca parte da L = 0.02. Sotto
quella soglia ogni colore diventa comunque `#000000`, quindi non perdiamo nulla.

**Test.** `test/engine/monotonic.test.ts` (tutte le tinte a passi di 1°) e
`test/engine/solve.test.ts`.

## 6. Quantizzazione (la regola floor/ceil)

**Intuizione.** La soluzione esatta cade "tra" due hex. Arrotondare al più vicino può farla
scivolare sotto soglia per un soffio. Allora proviamo tutti gli arrotondamenti possibili, per
eccesso e per difetto su ciascun canale, teniamo quelli che rispettano il vincolo e scegliamo
il più simile al colore ideale.

**Formula.** 2³ = 8 candidati, filtro sul vincolo, minimo ΔE_OK dall'ideale. Se nessuno passa,
L si sposta di 0.001 _lontano dallo sfondo_ e si riprova.

**Esempio.** L'arrotondamento "onesto" di clay a 4.5:1 è `#B65838` → **4.4875**: bocciato.
Vengono bocciati 6 candidati su 8; vince `#B65738` → 4.5207, con ΔE_OK 0.0013 dall'ideale
(invisibile: la soglia di percezione è 0.02).

**Test.** `test/engine/solve.test.ts`: `#B65838` deve risultare tra i rifiutati e il risultato
deve passare.

## 7. ΔE_OK (distanza tra colori)

**Intuizione.** In OKLab la distanza in linea retta tra due colori approssima quanto ci
sembrano diversi. Circa 0.02 è il minimo percepibile su grandi superfici. Il testo però è fatto
di tratti sottili, e su oggetti piccoli distinguiamo i colori molto peggio. Per questo chiediamo
molto di più.

**Formula.** $\Delta E_\text{OK} = \sqrt{\Delta L^2 + \Delta a^2 + \Delta b^2}$.
Soglie provvisorie: 0.10 con visione normale, 0.05 sotto simulazione di daltonismo.

**Esempio.** Ocra `#855900` e clay `#9B4020` del tema chiaro: ΔE_OK 0.078 (già sotto 0.10).

**Test.** `test/palette/palette.test.ts` (matrice di tutte le coppie, fallimento atteso e
dichiarato in Fase 1).

## 8. Simulazione del daltonismo

**Intuizione.** Nella protanopia e nella deuteranopia manca (o è spostato) un tipo di cono, e
l'asse rosso↔verde quasi collassa. Nella tritanopia collassa quello blu↔giallo. Il modello di
Machado et al. (2009) riduce questa perdita a una moltiplicazione per una matrice 3×3. Così
possiamo misurare se due colori di sintassi restano distinguibili anche per chi ha una CVD.

**Formula.** $\text{RGB}_\text{sim} = M_\text{deficit} \cdot \text{RGB}_\text{lin}$. Ogni riga
della matrice somma a 1, quindi i grigi restano grigi.

**Esempio.** Ocra `#855900` e clay `#9B4020` diventano, con la deuteranopia, `#736605` e
`#70641D`: ΔE_OK passa da 0.078 a **0.015**, praticamente lo stesso colore. Ecco perché la
palette provvisoria va rivista in Fase 2. Il canale che sopravvive a _ogni_ deficit è la
chiarezza L, quindi la gerarchia di luminosità è la nostra arma principale.

**Test.** `test/engine/cvd.test.ts`: matrici verificate cifra per cifra, grigi invariati,
collasso del rosso/verde per protan/deutan.

## 9. Compositing alpha e velature

**Intuizione.** Un colore semitrasparente (la selezione, per esempio) non ha un colore suo:
quello che vediamo è il _miscuglio_ con ciò che c'è sotto. Il contrasto del testo va quindi
misurato sul miscuglio, non sull'hex con l'alpha. VS Code mescola i valori _codificati_ (non
quelli lineari), e il risultato cambia parecchio.

**Formula.** $c = \alpha\, c_\text{sopra} + (1-\alpha)\, c_\text{sotto}$, canale per canale.

**Esempio.** Selezione `#5484B4` con alpha 42/255 su ivory → `#DFE6EA` (mescolando in luce
lineare verrebbe `#E9EBEC`, un colore diverso).

**Lezione di progetto.** Il primo tentativo calcolava prima i colori della sintassi e poi
l'alpha massimo della selezione che li lasciasse leggibili. Risultato: nel tema chiaro
_nessuna_ selezione era possibile, perché il commento era esattamente a 4.5:1, senza margine.
Il modello giusto è l'inverso: la selezione deve essere _visibile_ (ΔE ≥ 0.06), e il testo deve
essere leggibile su _ogni_ superficie su cui compare, comprese le pile "sfondo + riga corrente +
selezione". Il prezzo è che il commento, sullo sfondo nudo, ha 5.70:1 invece di 4.5:1.

**Test.** `test/engine/alpha.test.ts` (confini esatti di alpha e visibilità) e
`test/palette/palette.test.ts` (ogni testo rispetta il minimo su ogni pila, e il vecchio
approccio è registrato come impossibile).

## 10. Come VS Code risolve scope TextMate e semantic token

_Arriva in Fase 2_, quando assegneremo i ruoli della sintassi.
