# ☕ Lota Espresso Tracker

A mobile-first PWA for tracking espresso shots — built with clean HTML/CSS/JS.

![Lota Kopi](icons/helmet_girl.png)

## Features
- 📱 Mobile-first PWA (390px iPhone layout)
- ☕ Log grind, dose, yield, time per shot
- ⭐ 5-state rating system (Great → Bad)
- 📊 Weekly summary with bar chart
- 💡 Intelligent insights based on your data
- 🔄 Brew ratio calculator
- 💾 Offline-capable with localStorage
- 🎨 Specialty coffee aesthetic with DM Sans + DM Mono

## Screens
1. **Onboarding** — Hero splash with Lota Kopi mascot
2. **Home** — Today's stats, quick summary, recent shots
3. **New Shot** — Full input form with live timer + grind stepper
4. **Shot Detail** — Brew ratio, bean info, notes
5. **Weekly Summary** — Bar chart, insights, weekly stats

## Tech Stack
- Pure HTML / CSS / JavaScript (no frameworks)
- CSS custom properties (design tokens)
- Service Worker (offline PWA)
- localStorage (data persistence)
- Google Fonts: DM Sans + DM Mono

## Design System

### Spacing (8px grid)
```
--s-1: 4px  |  --s-2: 8px  |  --s-3: 12px  |  --s-4: 16px
--s-5: 20px |  --s-6: 24px |  --s-8: 32px  |  --s-10: 40px
```

### Color Tokens
```
--c-espresso:  #1C1208   (dark hero backgrounds)
--c-crema:     #C17F3E   (accent / primary action)
--c-caramel:   #E8A85F   (light accent)
--c-oat:       #F5EFE6   (page background)
--c-steam:     #FAF7F3   (card surfaces)
```

### Typography
- Display: DM Sans (300–700)
- Mono: DM Mono (400–500) for numeric values

## Setup

```bash
# Clone
git clone https://github.com/yourname/lota-espresso-tracker.git

# Serve locally (any static server)
npx serve .
# or
python3 -m http.server 3000
```

Open in Chrome → Add to Home Screen for full PWA experience.

## File Structure
```
lota-espresso-tracker/
├── index.html        # All 5 screens
├── styles.css        # Design system + component styles
├── app.js            # State, navigation, data logic
├── sw.js             # Service Worker
├── manifest.json     # PWA manifest
├── README.md
└── icons/
    ├── helmet_girl.png   # Onboarding hero
    ├── coffee_guy.png    # (Available for use)
    └── portafilter.png   # (Available for use)
```

---

*"Lota Kopi" means "lots of coffee" — track every shot, dial in your perfect espresso.*
