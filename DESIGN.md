# Design System — __PROJECT_TITLE__

## Principles
- **Clarity under field conditions:** High contrast, legible typography, generous tap targets, and instant dark/light theme toggling.
- **Traditional & durable CSS:** Single stylesheet (`src/styles/main.css`) powered by CSS custom properties—no runtime CSS-in-JS or fragile utility build chains.
- **Accessible by default:** Skip link, semantic landmarks (`header`, `main`, `aside`, `section`, `footer`), `aria-live` status updates, keyboard shortcut (`Ctrl/Cmd + Enter` to send), and visible `:focus-visible` rings.

## Color Tokens
- **Dark theme (default):** Deep slate canvas (`#0c1016`), elevated surface (`#131a24`), crisp borders (`#263345`), NVIDIA-inspired signal green accent (`#76b900`).
- **Light theme:** Neutral daylight paper (`#f4f6f9`), pure card surface (`#ffffff`), high-contrast ink (`#141c26`), accessible deep green accent (`#4c8600`).

## Interactive States
- **Demo Mode (amber dot):** No live proxy URL set; site remains interactive with guided offline responses.
- **Live / Proxy Online (green dot):** Connected to a healthy Nemotron gateway (`GET /health` succeeded).
- **Offline / Error (red dot):** Clear inline diagnostic message without losing operator input.
