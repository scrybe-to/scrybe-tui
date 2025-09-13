#!/bin/bash

# Set terminal type for compatibility with Ghostty
export TERM=xterm-256color
export COLORTERM=truecolor

# Run the TUI application
node index.js "$@"