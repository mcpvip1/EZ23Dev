# SimpleTri v2.2 — Complete Reverse-Engineered Specification & Standalone Web App Blueprint

> **Target Platform:** Google AI Studio (Full Standalone Client-Side Web Application — React + TypeScript + Tailwind CSS + IndexedDB)
>
> **Reverse-Engineering Source:** 100% verified directly from `SimpleTri.exe` (MSIL bytecode, `.rdlc` report XMLs, `#Strings`/`#US` heaps, embedded `AboutMe` resources), `SimpleTri.xml`, `SimpleTri.exe.config`, and `about me.txt`.

---

## 1. Executive Summary

**SimpleTri v2.2** is a high-speed **3-Digit (3D) Bookkeeping, Combinatorial Entry, Risk Limit, Carry/Hedging, and P&L Settlement System** originally built in Visual Basic .NET (Visual Studio 2008 / .NET 2.0) on Microsoft Access (`SimpleTri.dat` via Jet 4.0 OLEDB) with Microsoft ReportViewer (`.rdlc`).

This blueprint specifies the exact conversion of the entire desktop application into a **100% offline-capable, zero-backend standalone web application** with full feature parity, keyboard-first ergonomics, browser IndexedDB persistence, JSON backup/restore, messaging-app copy/paste interoperability, and printable report layouts.

### Legacy-to-Web Module Mapping

| Legacy VB.NET Component | Role in Original App | Standalone Web Equivalent |
| :--- | :--- | :--- |
| `MDIMain` | 4-zone live cockpit (Sales Entry, Over-Limit Queue, Carry Entry, Risk/KPI/Hot/Full/Ledger) | Main **Trading Desk** workspace view |
| `ModTran` | Shorthand parser (`xInput`), reverse compressor (`xInputReverse`), Toot/Bonus generator (`xBonusNo`, `xTootNo`) | Pure TypeScript `src/engine/parser.ts` & `src/engine/bonus.ts` |
| `Bet` & `Carry` forms | Grouped slip viewer, inline row editor (`Edited = 1`), group/row delete, Copy to Carry, Message/Group/Total/Current Total Copy | **Bet Ledger** & **Carry Ledger** modal/views |
| `Fighter` / `AddFighter` & `Owners` / `AddOwner` | Master CRUD for incoming agents ("Fighters") & upper dealers ("Owners") with custom `Commission`, `DRate`, `TRate` | **Fighters & Owners** directory + instant inline Quick-Add modal |
| `TwoLimitPercent` (`% / %`) | Split over-limit risk across 2 Owners by percentage and auto-save Carry slips | **2-Owner Split Carry (`% / %`)** modal/view |
| `Ledger` & `CashLedger` | 100-row $\times$ 10-pair (`000`–`999`) matrix ledger + 3-tab Cash 1 / Cash 2 / Balance threshold splitter | **Main Ledger & Cash Ledger** views |
| `LuckyNo`, `GameDate`, `ChangeDate` | Draw date switcher (`Calc.GameDate`), date editor, and Winning 3D + auto-generated `BonusNo` manager | **Draw & Lucky No** settings bar & modal |
| `ReportSales`, `ReportCarry`, `ReportSalesCarry`, `ReportBetCode`, `ReportCarryCode`, `tmpCReport`, `tmpLReport` | 7 embedded `.rdlc` print reports | **Reports & Settlement Center** with exact `@media print` layouts & CSV/Text export |
| `viewSelected` | Historical view-only P&L ledger filtered by a single Fighter or Owner | **Party History (View Only)** view |
| `Delete` (`opt1`–`opt7`, `At`/`Up To`) | Granular data purge utility | **Data Maintenance & Backup** (Purge + JSON Export/Import + Integrity Check) |
| `SimpleTri.dat` + `Interop.JRO` + `.bat` | Local Access `.mdb` database + compact & repair | **IndexedDB** (Dexie.js or native) + JSON Export/Import |

---

## 2. Exact Database Schema (Reconstructed from SQL & Typed DataSet)

Persist all data locally in **IndexedDB** (namespaced cleanly so multiple `GameDate` draws coexist in one database, matching the original app).

### 2.1 Core Tables

1. **`calc` (Global Settings — Single Active Record):**
   ```ts
   interface CalcSettings {
     id: 'default';
     gameDate: string;          // ISO date "YYYY-MM-DD" (Active Draw Date, e.g., "2020-08-16")
     limit: number;             // House break/risk cap per 3D number (e.g., 5000)
     commission: number;        // Default house/reference commission %
     dRate: number;             // Default Direct ("D") payout multiplier (e.g., 500 or 550)
     tRate: number;             // Default Toot/Bonus ("T") payout multiplier (e.g., 10)
   }
   ```

2. **`fighters` (Legacy `Fighter` — Incoming Sub-Agents / Customers):**
   ```ts
   interface Fighter {
     sno: number;               // Auto-increment primary key
     fighterNo: string;         // Unique short code / identifier (displayed in cboF & CustomerNo)
     fighterName: string;       // Display name
     commission: number;        // Commission % (Single/float)
     dRate: number;             // Direct payout rate (Int32)
     tRate: number;             // Toot/Bonus payout rate (Int32)
   }
   ```

3. **`owners` (Legacy `Owner` — Upper Dealers / Layoff Partners):**
   ```ts
   interface Owner {
     sno: number;               // Auto-increment primary key
     ownerNo: string;           // Unique short code / identifier (displayed in cboO & OwnerNo)
     ownerName: string;         // Display name
     commission: number;        // Commission % received from owner (Single/float)
     dRate: number;             // Direct payout rate from owner (Int32)
     tRate: number;             // Toot/Bonus payout rate from owner (Int32)
   }
   ```

4. **`betCodes` (Legacy `BetCode` — Shorthand Slip Lines):**
   ```ts
   interface BetCodeRecord {
     sno: number;               // Auto-increment unique row ID
     gameDate: string;          // Draw date "YYYY-MM-DD"
     betDay: string;            // Entry calendar date "YYYY-MM-DD"
     betDateTime: string;       // Formatted timestamp (e.g., "16/08/2020 14:35")
     customerNo: string;        // FighterNo
     code3D: string;            // Formatted display code (e.g., "123 R", "0 BK", "1 LP", "TRI")
     amount: string;            // Raw price expression string (e.g., "100", "200/100/50")
     commission: number;        // Snapshot of Fighter commission at entry time
     dRate: number;             // Snapshot of Fighter DRate
     tRate: number;             // Snapshot of Fighter TRate
     codeNo: string;            // Raw shorthand expression typed (e.g., "123+", "0*", "123/321/")
     rowTotal: number;          // Total stake across all expanded numbers for this line
     groupId: number;           // Batch/Slip group ID (auto-incremented per Save action)
     edited: 0 | 1;             // 1 = row was edited after saving (highlighted pink in UI)
   }
   ```

5. **`bets` (Legacy `Bet` — Expanded Individual 3D Entries):**
   ```ts
   interface BetRecord {
     id?: number;               // Auto-increment PK
     gameDate: string;          // Draw date "YYYY-MM-DD"
     betDay: string;            // Entry date "YYYY-MM-DD"
     betDateTime: string;
     customerNo: string;        // FighterNo
     no3D: string;              // Normalized 3-digit string "000".."999"
     amount: number;            // Numeric stake for this exact 3D number
     commission: number;
     dRate: number;
     tRate: number;
     codeNo: string;            // Parent raw shorthand
     code3D: string;            // Parent formatted code
     sno: number;               // Foreign key -> betCodes.sno (for cascade edit/delete)
     groupId: number;           // Foreign key -> betCodes.groupId (for cascade group delete)
     edited: 0 | 1;
   }
   ```

6. **`carryCodes` (Legacy `CarryCode`) & `carries` (Legacy `Carry`):**
   - Identical structure to `betCodes` and `bets`, replacing `customerNo` with `ownerNo`.

7. **`luckyNos` (Legacy `LuckyNo`) & `bonusNos` (Legacy `BonusNo`):**
   ```ts
   interface LuckyNoRecord {
     gameDate: string;          // Primary key ("YYYY-MM-DD")
     no3D: string;              // Winning 3-digit number "000".."999"
   }

   interface BonusNoRecord {
     id?: number;
     gameDate: string;          // Indexed by gameDate
     no3D: string;              // Auto-generated Toot/Proximity bonus 3D number
   }
   ```

8. **`hotCodes` / `hotNos` & `fullCodes` / `fullNos`:**
   - `hotCodes`: `{ sno, gameDate, hotNo (formatted), hotCode (raw shorthand) }`
   - `hotNos`: `{ id, gameDate, no3D, hotNo }` (expanded `"000".."999"` numbers highlighted in amber/orange)
   - `fullCodes`: `{ sno, gameDate, fullNo (formatted), fullCode (raw shorthand) }`
   - `fullNos`: `{ id, gameDate, no3D, fullNo }` (expanded `"000".."999"` closed/blocked numbers; triggers confirmation warning on Bet/Carry entry!)

---

## 3. Exact Core Algorithms (`ModTran`)

### 3.1 Complete 3D Shorthand Parser (`xInput`)

Every shorthand expression in `txtNoF`, `txtNoO`, `txtHotNo`, `txtFullNo`, or inline edit (`txtNoEdit`) MUST be parsed deterministically into:
```ts
interface ParsedEntry {
  displayCode: string;                       // e.g., "123 R", "0 BK", "1 LP", "TRI"
  rawCodeNo: string;                         // Original input expression
  items: { no3D: string; amount: number }[]; // Normalized 3-digit numbers & amounts
  rowTotal: number;                          // Exact sum of all item amounts
  ruleTag: string;                           // Badge for live preview
}
```

#### Complete Grammar (100% Verified from `SimpleTri.exe` & `AboutMe` Resource)

| # | Category | Input Syntax | Display Code | Mathematical Expansion Rule | Count |
| :- | :--- | :--- | :--- | :--- | :--- |
| 1 | **Direct** | `ddd` (e.g., `123`) | `123` | Exact 3-digit number | $1$ |
| 2 | **Triples (`Tri`)** | `///` | `TRI` | `000, 111, 222, 333, 444, 555, 666, 777, 888, 999` | $10$ |
| 3 | **Brake (`d*`)** | `d*` (e.g., `0*`) | `0 BK` | All 3-digit numbers $abc \in [000..999]$ where $(a + b + c) \bmod 10 = d$. (Example `0*`: `000, 019, 028, 037, 046, 055, ..., 992`) | $100$ |
| 4 | **F-Series** | `dd/` (e.g., `00/`) | `00/` | Fixed hundreds & tens, wildcard ones `0..9`: `000, 001, ..., 009` | $10$ |
| 5 | **FB-Series** | `d/d` (e.g., `0/0`) | `0/0` | Fixed hundreds & ones, wildcard tens `0..9`: `000, 010, ..., 090` | $10$ |
| 6 | **B-Series** | `/dd` (e.g., `/00`) | `/00` | Wildcard hundreds `0..9`, fixed tens & ones: `000, 100, ..., 900` | $10$ |
| 7 | **Back-Pair Series** | `d//` (e.g., `5//`) | `5//` | Fixed hundreds `d` + matching pair `00..99`: `500, 511, 522, ..., 599` | $10$ |
| 8 | **Split-Pair Series** | `/d/` (e.g., `/5/`) | `/5/` | Matching hundreds & ones `0..9` around `d`: `050, 151, 252, ..., 959` | $10$ |
| 9 | **Front-Pair Series** | `//d` (e.g., `//5`) | `//5` | Matching pair `00..99` + fixed ones `d`: `005, 115, 225, ..., 995` | $10$ |
| 10 | **1-Digit LP** | `d+` (e.g., `1+`) | `1 LP` | All 3-digit numbers containing at least one digit `d` | $10^3 - 9^3 = 271$ |
| 11 | **2-Digit Distinct LP** | `ab+` ($a \neq b$, e.g., `45+`) | `45 LP` | Unique union of all permutations of `ab0..ab9` (`450R..459R`) | $8\times 6 + 2\times 3 = 54$ |
| 12 | **2-Digit Pair LP** | `aa+` (e.g., `44+`) | `44 LP` | Unique union of all permutations of `aa0..aa9` (`440R..449R`) | $9\times 3 + 1 = 28$ |
| 13 | **R (Permutations)** | `d...d+` (3 to 8 digits) | `123 R` | Unique 3-permutations without reusing digit positions. For $n$ distinct digits: $P(n,3) = n(n-1)(n-2)$. For repeated 3-digit multiset like `112+`: `112, 121, 211` ($3$). For `111+`: `111` ($1$). | $n=3\to 6$, $4\to 24$, $5\to 60$, $6\to 120$, $7\to 210$, $8\to 336$ |
| 14 | **R Pair (`++`)** | `d...d++` (3 to 8 digits) | `123++` | All 3-digit strings using unique digit set $D$ ($n=\vert{}D\vert{}$) **excluding triples** ($a=b=c$). Formula: $n^3 - n$. | $n=3\to 24$, $4\to 60$, $5\to 120$, $6\to 210$, $7\to 336$, $8\to 504$ |
| 15 | **R Pair Tri (`+++`)** | `d...d+++` (3 to 8 digits) | `123+++` | Full Cartesian product $D^3$ (distinct + pairs + triples). Formula: $n^3$. | $n=3\to 27$, $4\to 64$, $5\to 125$, $6\to 216$, $7\to 343$, $8\to 512$ |

#### Exclusions (`-`)
- Syntax: `<baseExpr>-<excl1>` or `<baseExpr>-<excl1>-<excl2>` (also allow comma/space separated, e.g., `123+-123`, `123+ - 123 - 321`, `0*-000-555`).
- Removes matching 3-digit numbers from the expanded set and updates `rowTotal`.
- Display format in legacy app: `<displayCode> (-) <excl1>` (or `<excl1>,<excl2>`).

#### Tiered Split-Pricing with `/` (Straight vs. R-Permutations)
Let `numTokens` be non-empty 3-digit numbers split by `/` from `numberExpr`, `prices` be numeric amounts split by `/` from `priceExpr`, and $R$ be the set of unique 3-digit permutations of `numTokens[0]` (all `numTokens` must be permutations of the same digit multiset):

1. **`123` with `200/100`:** `123` $= 200$; remaining $5$ permutations in $R \setminus \{123\}$ $= 100$ each $\rightarrow$ Total $= 700$.
2. **`123/321` with `200/100`:** BOTH `123` and `321` $= 200$; remaining $4$ permutations $= 100$ each $\rightarrow$ Total $= 800$.
3. **`123/321/` with `200/100/50`:** Positional tiering (`prices.length === numTokens.length + 1` or trailing `/`): `123` $= 200$, `321` $= 100$, remaining $4$ permutations $= 50$ each $\rightarrow$ Total $= 500$.
4. **`123/132/321` with `200/100`:** `123, 132, 321` $= 200$; remaining $3$ permutations $= 100$ each $\rightarrow$ Total $= 900$.

> **Critical Rule:** When `prices.length === 2` and `numTokens.length >= 1` (without trailing `/` and 3rd price), ALL listed `numTokens` receive `prices[0]` and ALL remaining permutations receive `prices[1]`. Positional 1-to-1 tiering triggers when `prices.length === numTokens.length + 1` (e.g., `123/321/` with `200/100/50`). Also support `112` (3-permutation pair) with `200/100` (`112=200`, `121=100`, `211=100`, total $= 400$).

---

### 3.2 Exact `xBonusNo` & `xTootNo` Algorithm (Verified from `ModTran` MSIL)

When the operator saves a `LuckyNo` (e.g., `WinNo = "123"`), SimpleTri automatically clears old `BonusNo` rows for that `GameDate` and populates `BonusNo` using `xBonusNo(WinNo)`:

1. **Compute adjacent numbers (`WinNo - 1` and `WinNo + 1`):**
   - If `WinNo === "000"`: adjacent set is `["001"]` (optional setting to wrap `"999"`).
   - If `WinNo === "999"`: adjacent set is `["998"]` (optional setting to wrap `"000"`).
   - Otherwise: `pad3(parseInt(WinNo, 10) - 1)` and `pad3(parseInt(WinNo, 10) + 1)`.
2. **Compute `xTootNo(WinNo)` (Other Permutations):**
   - All unique permutations of the 3 digits of `WinNo` **excluding `WinNo` itself**:
     - Triple (`555`): $0$ permutations.
     - Pair (`112`): $2$ permutations (`121, 211`).
     - Distinct (`123`): $5$ permutations (`132, 213, 231, 312, 321`).
3. **Final `BonusNo` Set:**
   - Union of `xTootNo(WinNo)` and the adjacent set (deduplicated, excluding `WinNo` itself):
     - Triple (`555`) $\rightarrow$ `["554", "556"]` ($2$ numbers)
     - `000` $\rightarrow$ `["001"]` ($1$ number)
     - `999` $\rightarrow$ `["998"]` ($1$ number)
     - Pair (`112`) $\rightarrow$ `["121", "211", "111", "113"]` ($4$ numbers)
     - Distinct (`123`) $\rightarrow$ `["132", "213", "231", "312", "321", "122", "124"]` ($7$ numbers)

---

### 3.3 Exact Settlement & P&L Formulas (Verified from `bResult` & `cResult` SQL)

#### A. Sales Settlement (`bResult` — Per Fighter for `GameDate`)
For each `CustomerNo` present in `bets` for the active `GameDate`:
- $\text{Amount} = \sum \text{Bet.Amount}$
- $\text{Commission} = \max(\text{Bet.Commission})$, $\text{DRate} = \max(\text{Bet.DRate})$, $\text{TRate} = \max(\text{Bet.TRate})$
- $\text{CommissionAmount} = \frac{\text{Amount}}{100} \times \text{Commission}$
- $\text{WinAmt}$ (`D-Price`) $= \sum \{\text{Bet.Amount} \mid \text{Bet.no3D} = \text{LuckyNo}\}$
- $\text{BonusAmt}$ (`T-Price`) $= \sum \{\text{Bet.Amount} \mid \text{Bet.no3D} \in \text{BonusNo}\}$
- $\text{GrossWinAmount} = \text{WinAmt} \times \text{DRate}$
- $\text{GrossBonusAmount} = \text{BonusAmt} \times \text{TRate}$
- **$\text{NetAmount} = \text{Amount} - \text{CommissionAmount} - \text{GrossWinAmount} - \text{GrossBonusAmount}$**
- Display rounding: `Math.round(NetAmount)`
- **Color Coding:**
  - `NetAmount < 0`: **Red** (House owes Fighter)
  - `NetAmount >= 0`: **Black/Emerald** (Fighter owes House)

#### B. Carry Settlement (`cResult` — Per Owner for `GameDate`)
Identical formula applied to `carries` grouped by `OwnerNo`:
- **$\text{NetAmount} = \text{Amount} - \text{CommissionAmount} - \text{GrossWinAmount} - \text{GrossBonusAmount}$**
- **Color Coding (Inverted vs Sales!):**
  - `NetAmount >= 0`: **Red** (House owes Owner)
  - `NetAmount < 0`: **Black/Emerald** (Owner owes House)

#### C. Combined Grand Total (`rptSalesCarry.rdlc`)
$$\text{House Net Total} = \text{Round}\!\left(\sum \text{bResult.NetAmount}\right) - \text{Round}\!\left(\sum \text{cResult.NetAmount}\right)$$
- **Red** if $< 0$ (House Loss), **Black/Emerald** if $\ge 0$ (House Profit).

#### D. Live Trading Desk KPI Table (`gS` on `MDIMain`)
Computes 9 live summary rows for the active `GameDate`:
1. **`Limit`**: `Calc.limit` (editable)
2. **`Times`**: $\text{Limit} > 0 ? \frac{\text{NetSales}}{\text{Limit}} : 0$ (formatted to 2 decimals)
3. **`Sales`**: Total `bets.amount`
4. **`Carry`**: Total `carries.amount`
5. **`Net Sales`**: $\text{Sales} - \text{Carry}$
6. **`%` (Commission)**: $\text{Round}\!\left(\frac{\text{NetSales}}{100} \times \text{Calc.commission}\right)$
7. **`Gross Profit`**: $\text{NetSales} - \text{Commission}$
8. **`D/T` (Payout)**: $(\text{NetHeld}[\text{LuckyNo}] \times \text{Calc.dRate}) + \left(\sum_{b \in \text{BonusNo}} \text{NetHeld}[b] \times \text{Calc.tRate}\right)$
9. **`Net P/L`**: $\text{GrossProfit} - \text{D/T Payout}$ (Red if $< 0$)

---

### 3.4 Smart Over-Limit Compressor (`xLimitNo2Code` & `xSort` / `xRound`)

One of SimpleTri's signature workflow features in `MDIMain`:
1. **`xLimit()`**: Aggregates `NetHeld[n] = TotalBet[n] - TotalCarry[n]` across all 1,000 numbers (`000`–`999`) using a `Float64Array(1000)` in $< 2\text{ ms}$. Every number where `NetHeld[n] > Limit` is pushed to the Over-Limit queue (`gL`) with `overAmt = NetHeld[n] - Limit`.
2. **`xSort()` & `xLimitNo2Code()` (`Sort` button)**:
   - Detects if all 10 triples (`000..999`) have identical over-limit amounts $\rightarrow$ compresses into `TRI` (`///`).
   - Groups remaining numbers by sorted digit signature (e.g., `123` family):
     - If all permutations of the family are present with the **same** amount $\rightarrow$ compresses into `123 R` (`123+`) @ `amount`!
     - If all permutations are present with **2 price tiers** (e.g., `123=200` and the other 5 `=100`) $\rightarrow$ compresses into `123` @ `200/100` (or `123/321` @ `200/100`)!
   - Sorts cleanly by amount descending or number ascending so the operator can read/send compact carry lists to Upper Owners.
3. **`xRound()` (`Round` button)** & **`cmdGoTens` (`>>>`)**:
   - Rounds over-limit amounts cleanly (e.g., rounding up/to nearest 50 or 100 or clean 10s, matching `cmdRound` & `cmdGoTens`) before transferring to the Carry staging grid (`gO`).

---

### 3.5 Messaging Copy & Smart Paste (`MessagePaste` & `cmdMessageCopy`)

- **Copy Formats (from `Bet` / `Carry` / `MDIMain` Save):**
  - **Save Auto-Copy / `Message Copy`:** Clean chat-ready lines (`123 R=100\n0 BK=50\n...\nTotal=5,600`), prefixed with `` `Q `` for Carry slips and `` ` `` for Bet slips.
  - **`Group Copy`:** Exports a specific `GroupID` with header `No.(GroupNo) dd/MM/yyyy - hh:mm` and group subtotal.
  - **`Total Copy`:** Exports `CustomerNo / OwnerNo` + `All Total = ...`.
  - **`Current Total`:** Computes & copies the party's live settlement snippet:
    ```text
    FighterNo
    Total = 50,000
    Lucky No (456)
    D = 100
    T = 50
    (-) You = -12,500
    ```
- **Smart `MessagePaste` (Right-Click `Paste` or Paste Button on Fighter `gF` / Carry `gO`):**
  - Accepts pasted multi-line text from Viber/Messenger/LINE/SMS/Notepad.
  - Parses lines with `=`, `+=`, `R`, `BK`, `LP`, `TRI`, `(-)`, `@`, `/` split prices, ignores summary/header lines (`Total=`, `No.(`, timestamps), runs every valid line through `xInput`, and stages them into `gF` or `gO` immediately (showing a non-blocking alert `"Wrong Message!"` for any unparseable lines while keeping valid lines).

---

## 4. Application UI / UX Specification

Design a **fast, crisp, high-density desktop-grade web interface** (light/dark theme toggle, monospace numeric alignment, zero clutter, full keyboard navigation).

### 4.1 Top Navigation Bar & Global Draw Controls
- **App Title & Active Draw Badge:** `SimpleTri Web v2.2` | Active `GameDate` picker (clicking opens `GameDate` switcher) | Live Clock (`lblTime`).
- **Main Views / Tabs:**
  1. **Trading Desk (`MDIMain`)** — Default home screen
  2. **Bet History (`Bet`)** — Slip manager & editor for Fighters
  3. **Carry History (`Carry`)** — Slip manager & editor for Owners
  4. **Main Ledger (`Ledger`) & Cash Ledger (`CashLedger`)** — Full `000`–`999` 10-pair matrix + Cash 1 / Cash 2 / Balance tabs
  5. **Reports & Settlement** — `Sales` (`bResult`), `Carry` (`cResult`), `Sales && Carry` side-by-side, `Selected (View Only)`, `Print Carry` (`tmpCReport`), `Print Ledger` (`tmpLReport`), plus **What-If Winning Number Simulator**
  6. **Setup & Maintenance** — `Fighters`, `Owners`, `Lucky No & BonusNo`, `Change Date`, `Delete / Purge` (`opt1`–`opt7`, `At`/`Up To`), `JSON Backup/Restore`, `Parser Cheat Sheet & 20 Self-Tests`

### 4.2 View 1: Trading Desk (`MDIMain`) — Exact 4-Zone Layout
1. **Left Column — Fighter Sales Entry (`gF`):**
   - Fighter selector (`cboF`) with instant search & Quick-Add (`AddFighter` if new name typed) + inline editable `Com%`, `DRate`, `TRate`.
   - Rapid input row: `No` (`txtNoF`) + `Amount` (`txtAmtF`) with **Live Expansion Preview Strip** (shows rule badge, count, total, and **Full No / Hot No warning badges**).
   - **Keyboard Loop:**
     - `Enter` in `txtNoF` $\rightarrow$ validates & focuses `txtAmtF`.
     - `Down Arrow` in `txtNoF` $\rightarrow$ appends `+` shortcut (matching legacy VB `KeyCode = 40`).
     - `Enter` in `txtAmtF` $\rightarrow$ checks `FullNo` (if Full, prompts *"This is Full No! Are You Sure?"*), appends to `gF`, immediately updates `txtTotalF` & returns focus to `txtNoF`.
     - `F3` anywhere $\rightarrow$ commits `gF` (`Save Sales`), auto-copies slip summary, clears `gF`, refreshes Over-Limit & KPIs.
   - Staging Grid (`gF`) with `#`, `No`, `Amount`, `Total`, Double-Click to edit, `Delete` key to remove, Right-Click/Button `Paste` (`MessagePaste`), `...` (open `Bet` form), and `Clear`.

2. **Center Column — Over-Limit Risk Queue (`gL`) & Transfer Controls:**
   - Displays all numbers exceeding `Calc.limit` (`#`, `3D No`, `Over`, `Total`).
   - Toolbar: `Sort` (`xSort` + `xLimitNo2Code` smart compressor), `Round` (`xRound`), `% / %` (opens `TwoLimitPercent` 2-Owner Split Carry modal), and `txtTotalL`.
   - Vertical transfer buttons between `gL` and `gO`: `>` (1 line), `>>` (All), `>>>` (All rounded to tens), `<` (1 line back), `<<` (All back).

3. **Right-Center Column — Owner Carry Entry (`gO`):**
   - Owner selector (`cboO`) with Quick-Add (`AddOwner`) + inline `Com%`, `DRate`, `TRate`.
   - Manual `txtNoO` + `txtAmtO` (reusing full `xInput` parser) + staging grid `gO` + `Paste` (`MessagePaste`).
   - Actions: `Carry (F6)` (`cmdSaveO`), `...` (open `Carry` form), `Print Carry` (`tmpCReport`), `Clear`.

4. **Bottom / Right Analytics Panel:**
   - **KPI & Limit Box (`gS`):** Editable `Limit`, `%`, `D/T` Rate + 9 live KPI rows (`Limit`, `Times`, `Sales`, `Carry`, `Net Sales`, `%`, `Gross Profit`, `D/T`, `Net P/L`).
   - **Quick Number & Party Inspector:**
     - `All No` input (`txtAllNo`, supports `123` or `123+`) $\rightarrow$ displays `Sales`, `Balance`, `Take` (`Limit - Balance`), and permutation mini-grid `gB`.
     - `Fighter/Owner` toggle (`chkCarry`) + Party input + `3D No` $\rightarrow$ displays that party's exact exposure on that number.
   - **Hot Numbers (`gHot` / `gHotCode`) & Full Numbers (`gFull` / `gFullCode`):**
     - Shorthand inputs (`txtHotNo`, `txtFullNo`) + Clear (`X`) buttons + click/Delete to remove individual codes.
   - **Collapsible Live 1,000-Number Ledger (`Show Ledger` toggle):**
     - 100-row $\times$ 10-pair matrix (`000`–`999`) with `0`–`9` hundred-block jump buttons and red/amber over-limit cell highlighting.

### 4.3 View 2 & 3: Bet History (`Bet`) & Carry History (`Carry`)
- Date picker (`dtpDate` / `GameDate`) + Left Master List (`gT`: `#`, `Fighter/Owner`, `Total Amount`) + Right Detail Grid (`g`) grouped by `GroupID` with group subtotals and pink highlight for `Edited = 1` rows.
- Inline Edit Box (`GroupBox1`: `txtNoEdit`, `txtAmtEdit`, `Edit Save`, `Edit Cancel`) triggered by double-clicking any row (re-expands `bets`/`carries` rows and updates `Edited = 1`).
- Action Bar: `Copy`, `Message Copy`, `Group Copy`, `Total Copy`, `Current Total`, `Copy to Carry` (on `Bet` form — sends selected Bet rows directly into Carry staging `gO`!), `Print` (`rptBetCode` / `rptCarryCode`), and `DELETE` (supports deleting selected row(s), entire Group, or entire Party with confirmation).

### 4.4 View 4: Two-Owner Split Carry (`TwoLimitPercent` — `% / %`)
- Select `Owner 1` (`cboO1` + `Com/DRate/TRate`) with `Limit % 1` and `Owner 2` (`cboO2` + `Com/DRate/TRate`) with `Limit % 2`.
- Grid columns: `3DNo | Over Limit | Owner 1 | Bal 1 | Owner 2 | Final Balance`.
- Summary strip: `Total Limit`, `Total Owner 1`, `Total Owner 2`, `Total Balance`.
- `Calculate`, `Save` (commits both Owner 1 and Owner 2 slips to `carries` & `carryCodes` in one transaction), and `Clear`.

### 4.5 View 5: Main Ledger & Cash Ledger (`Ledger` & `CashLedger`)
- **Main Ledger:** 100 rows $\times$ 10 pairs (`000`..`099` through `900`..`999`) showing Net Held (`TotalBet - TotalCarry`), cells $> \text{Limit}$ highlighted red, bottom column totals (`Sum(C2)..Sum(C20)`), plus **Print** (`tmpLReport` 20-column A4 sheet).
- **Cash Ledger:** Input threshold `txtCash` + 3 Tabs:
  - `Cash 1`: $\min(\text{NetHeld}, \text{txtCash})$ per number + `Cash 1 - Print`
  - `Cash 2`: $\max(0, \text{NetHeld} - \text{txtCash})$ per number + `Cash 2 Print`
  - `Balance`: Remaining net balance + `Balance Print`

### 4.6 View 6: Reports, Settlement & View-Only History
- **Sales (`bResult`)**, **Carry (`cResult`)**, and **Sales && Carry (Side-by-Side Landscape)** matching exact `.rdlc` column layouts, color rules (inverted Red/Black on Carry!), and Grand Net Total formula.
- **What-If Simulator:** Enter any hypothetical 3D number without saving `LuckyNo` to preview exact `D-Price`, `T-Price`, and `House Net Total` across all Fighters and Owners.
- **Selected (View Only):** Pick any Fighter or Owner to inspect their multi-draw history (`BetDay`, `Amount`, `Com`, `Rate`, `WinNo`, `WinPrice`, `NetAmount`).
- **Print Styles (`@media print`):** Clean monochrome/high-contrast print CSS for all 7 reports (`rptBetCode`, `rptCarryCode`, `rptSales`, `rptCarry`, `rptSalesCarry`, `rptCReport`, `rprLReport`).

### 4.7 View 7: Setup, Purge & Parser Self-Tests
- **Fighters & Owners CRUD** tables.
- **Lucky No Manager:** Set/Edit/Delete `LuckyNo` for any `GameDate`, showing the exact auto-generated `BonusNo` pills.
- **Data Purge (`Delete`):** 7 radio options (`Sales`, `Carry`, `Sales && Carry && Lucky No`, `Lucky No`, `Fighter`, `Owner`, `All Data`) + `At` vs `Up To` date mode with confirmation dialog.
- **Backup & Restore:** One-click Export/Import full database `.json` file (replaces `SimpleTri.dat` & `.bat` scripts) + CSV export.
- **Built-In Parser Self-Test Suite (20 Automated Verification Tests):**
  1. `123` @ `100` $\rightarrow$ 1 item, total `100`
  2. `///` @ `100` $\rightarrow$ 10 items (`TRI`), total `1,000`
  3. `0*` @ `10` $\rightarrow$ 100 items (`0 BK`, includes `000`, `019`, `992`), total `1,000`
  4. `1*` @ `10` $\rightarrow$ 100 items (`1 BK`, includes `001`, `777`, `993`), total `1,000`
  5. `00/` @ `100` $\rightarrow$ 10 items (`000`..`009`), total `1,000`
  6. `0/0` @ `100` $\rightarrow$ 10 items (`000`..`090`), total `1,000`
  7. `/00` @ `100` $\rightarrow$ 10 items (`000`..`900`), total `1,000`
  8. `5//` @ `100` $\rightarrow$ 10 items (`500, 511..599`), total `1,000`
  9. `/5/` @ `100` $\rightarrow$ 10 items (`050, 151..959`), total `1,000`
  10. `//5` @ `100` $\rightarrow$ 10 items (`005, 115..995`), total `1,000`
  11. `1+` @ `10` $\rightarrow$ 271 items (`1 LP`), total `2,710`
  12. `45+` @ `10` $\rightarrow$ 54 items (`45 LP`), total `540`
  13. `44+` @ `10` $\rightarrow$ 28 items (`44 LP`), total `280`
  14. `123+` @ `100` $\rightarrow$ 6 items (`123 R`), total `600`
  15. `123++` @ `100` $\rightarrow$ 24 items, total `2,400`
  16. `123+++` @ `100` $\rightarrow$ 27 items, total `2,700`
  17. `12345678+` @ `1` $\rightarrow$ 336 items; `12345678++` $\rightarrow$ 504 items; `12345678+++` $\rightarrow$ 512 items
  18. `123+-123-321` @ `100` $\rightarrow$ 4 items (`132, 213, 231, 312`), total `400`
  19. Split Pricing: `123` @ `200/100` (`700`), `123/321` @ `200/100` (`800`), `123/321/` @ `200/100/50` (`500`), `123/132/321` @ `200/100` (`900`)
  20. `xBonusNo`: `"123"` $\rightarrow$ 7 items (`132, 213, 231, 312, 321, 122, 124`), `"112"` $\rightarrow$ 4 items (`121, 211, 111, 113`), `"555"` $\rightarrow$ 2 items (`554, 556`), `"000"` $\rightarrow$ 1 item (`001`), `"999"` $\rightarrow$ 1 item (`998`).

---

## 5. Ready-to-Use Prompt for Google AI Studio

Paste this prompt along with `SimpleTri_Documentation.md` into **Google AI Studio**:

> **Prompt:**
> "Read the attached `SimpleTri_Documentation.md` specification completely. It is a 100% reverse-engineered blueprint of my legacy VB.NET desktop app **SimpleTri v2.2**.
>
> Build the full, standalone, offline-first web application **SimpleTri Web v2.2** using React, TypeScript, Tailwind CSS, and IndexedDB (with `localStorage` fallback).
>
> Requirements:
> 1. Implement the complete `ModTran` parser (`src/engine/parser.ts`) with ALL 15 shorthand patterns (`ddd`, `///`, `d*` Brake 100 nos, `dd/`, `d/d`, `/dd`, `d//`, `/d/`, `//d`, `d+` 271 nos, `ab+` 54 nos, `aa+` 28 nos, 3-to-8-digit `+`/`++`/`+++`), `-` exclusions, all 4 `/` tiered split-pricing patterns, `MessagePaste` parser, `xLimitNo2Code` smart compressor, and `xBonusNo`/`xTootNo` generator. Include the 20 automated self-tests in Settings so I can verify 20/20 PASS immediately.
> 2. Implement the exact 4-zone **Trading Desk (`MDIMain`)** with keyboard-first entry (`Enter` loop, `Down Arrow` appends `+`, `F3` Save Sales, `F6` Save Carry), live `Float64Array(1000)` risk aggregation, Over-Limit queue (`Sort`, `Round`, `>`, `>>`, `>>>`, `<`, `<<`), Hot/Full numbers (with Full No confirmation prompt), 9-row KPI `gS` panel, quick number/party inspector, and collapsible 1,000-number Ledger.
> 3. Implement **Bet & Carry History** (grouped by `GroupID`, inline edit setting `Edited = 1` with pink highlight, Copy to Carry, Message/Group/Total/Current Total clipboard copy), **2-Owner Split Carry (`% / %`)**, **Main Ledger & 3-Tab Cash Ledger**, **Reports & Settlement (`bResult`, `cResult`, side-by-side `Sales && Carry` with exact inverted Carry colors & What-If simulator, plus `@media print` for all 7 reports)**, **View-Only Party History**, and **Setup / 7-Option Delete Purge / JSON Backup & Restore**.
> 4. Make every feature 100% functional with sample demo data optional via a button—no mock stubs or unfinished screens."