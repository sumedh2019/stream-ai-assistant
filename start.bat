@echo off
title Nova Stream AI
echo Starting Nova Stream AI...
start "" http://127.0.0.1:3710
node "%~dp0server.js"
pause
