# Orderly & Creative — Two Types of Workers

An interactive, zero-dependency static web essay exploring how two workers with identical energy budgets and identical work physics—differing only in their battery ignition threshold $E_{\text{on}}$—can produce either **team synergy** ($A + B > \max(A + A,\; B + B)$) or **mutual burnout**.

## The Three-Equation Interdependent Model

Both workers perform the exact same type of work ($u_1 + u_2 \to O$). There is no artificial role lock-in and no gratification energy bonus:

1. **Order $O(t)$** *(shared work vs. daily entropy)*:
   $$\frac{dO}{dt} = \eta (u_1 + u_2)\left(1 - \frac{O}{P}\right) - \delta O$$

2. **Capacity $P(t)$** *(rapid transformation expands the space via a smooth Hill dimmer; unmaintained gap erodes it)*:
   $$\frac{dP}{dt} = \alpha \, v_+ \cdot \frac{v_+^n}{v_+^n + v_0^n} - \rho (P - O), \qquad v_+ = \max\!\left(0, \frac{dO}{dt}\right)$$

3. **Worker Energy $E_i(t)$** *(identical recovery rate slowed by Mess $P - O$, one threshold dial $E_{\text{on}, i}$)*:
   $$\frac{dE_i}{dt} = \frac{r}{1 + c(P - O)} - u_i(t)$$

### Worker Hysteresis Rule
- **Resting ($u_i = 0$):** Charges until $E_i \ge E_{\text{on}, i}$, then switches on.
- **Working ($u_i = \kappa E_i$):** Discharges into Order until $E_i \le E_{\text{floor}}$, then switches off to recharge.
- **Orderly ($E_{\text{on}} = 5.0$):** Steadies daily Order in frequent bursts, staying well below the Hill inflection $v_0$, so Capacity slowly sags via $-\rho(P - O)$.
- **Creative ($E_{\text{on}} = 38.0$):** Waits until charged, then sweeps up accumulated Mess so rapidly ($v_+ \gg v_0$) that the Hill dimmer opens to ~1 and Capacity expands—relying on Orderly to consolidate the gains.

## Variables & Default Parameters

Matches `window.WorkSim.CONSTANTS` in [sim.js](sim.js):

| Symbol | Name | Default | Role |
| :--- | :--- | :---: | :--- |
| $O(t)$ | Order | `16.0` ($O_0$) | Realized order inside the home ($0 \le O \le P$). |
| $P(t)$ | Capacity | `20.0` ($P_0$), `[12.0, 140.0]` | Structural ceiling / "idea of the space." |
| $P - O$ | Mess | — | Unmaintained gap that erodes $P$ and drags rest. |
| $E_i(t)$ | Worker Energy | — | Battery fuel for worker $i$. |
| $\eta$ | Work Efficiency | `4.8` | Rate at which effort restores Order toward $P$. |
| $\delta$ | Daily Entropy | `0.22` | Natural decay rate of Order. |
| $v_0, n$ | Hill Dimmer Half-Point & Steepness | `22.0`, `4` | Smooth dimmer weight $v_+^n / (v_+^n + v_0^n)$ replacing a binary threshold. |
| $r$ | Base Rest Rate | `2.0` | Identical baseline energy recovery rate for both workers. |
| $\kappa$ | Discharge Rate | `1.0` | Effort spent per unit of energy while active. |
| $E_{\text{floor}}$ | Exhaustion Floor | `2.5` | Energy level at which an active worker stops to rest. |
| $E_{\text{on}}$ | Start Threshold | `5.0` (Orderly) / `38.0` (Creative) | The **only** parameter distinguishing worker archetypes. |

## Regimes & Presets

Measured steady-state behavior over $t \in [150, 300]$ in `sim.js`:

| Preset | $\alpha$ (Inspiration Leap) | $c$ (Mess Rest Drag) | $\rho$ (Erosion) | `A + A` Mean $O$ | `B + B` Mean $O$ | `A + B` Mean $O$ | Outcome |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **Harmony** | `2.2` | `0.04` | `0.055` | `10.5` | `15.7` | **`19.9`** | **Synergy:** `A + B` beats both identical pairs and all intermediate generalists ($P \approx 93.5$ end). |
| **Crash & Burn** | `7.2` | `0.26` | `0.045` | `9.9` | `6.5` | **`6.8`** | **Mutual Burnout:** Over-expansion widens $P - O$, choking rest so `A + B` falls below `A + A`. |

## File Structure & Static Hosting

Everything is pure HTML, CSS, and vanilla JavaScript with zero external dependencies or build steps:

- `index.html` — Progressive 7-part explorable essay (classic `<script defer>` loading; works both on static hosts and via `file://`).
- `styles.css` — Warm editorial paper theme, accessible native range sliders, and `prefers-reduced-motion` support.
- `sim.js` — 3-equation dynamical system engine (`window.WorkSim`).
- `house.js` — Unified 5-wing architectural cutaway Canvas 2D renderer (`window.HouseRenderer`) and rolling timeline sparkline.
- `app.js` — Interactive UI bindings, progressive section reveal, and `IntersectionObserver`-throttled animation loop.

Open `index.html` directly in any browser or deploy the repository root directly on GitHub Pages, Cloudflare Pages, Netlify, or `python -m http.server`.
