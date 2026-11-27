@echo off
rem Coach Express : lancer le jeu sur l'ordinateur (double-clic sur ce fichier).
rem La premiere fois, il installe ce dont le jeu a besoin, puis propose un menu.
chcp 65001 >nul
setlocal
cd /d "%~dp0"
title Coach Express

where npm >nul 2>nul
if errorlevel 1 (
  echo Node.js n'est pas installé : télécharge-le sur https://nodejs.org puis relance ce fichier.
  pause
  exit /b 1
)

if not exist node_modules (
  echo Première fois : installation de ce dont le jeu a besoin...
  call npm install
  if errorlevel 1 goto erreur
)

:menu
echo.
echo   ===== COACH EXPRESS =====
echo.
echo   1. Jouer                   (version de développement, http://localhost:5173)
echo   2. Installer l'application (version finale, http://localhost:4173)
echo   3. Lancer les tests
echo   4. Quitter
echo.
choice /c 1234 /n /m "  Ton choix (1, 2, 3 ou 4) : "
if errorlevel 4 goto fin
if errorlevel 3 goto tests
if errorlevel 2 goto appli

:jouer
echo.
echo   Le jeu s'ouvre dans ton navigateur. Garde cette fenêtre ouverte pendant que tu joues ;
echo   ferme-la (ou Ctrl+C) pour arrêter le jeu.
echo.
call npm run dev -- --open
goto fin

:appli
echo.
echo   Fabrication de la version finale...
call npm run build
if errorlevel 1 goto erreur
echo.
echo   Dans Chrome ou Edge, clique sur « Installer le jeu » (en-tête) ou sur l'icône
echo   d'installation de la barre d'adresse. Ensuite, le jeu se lance depuis le menu Démarrer,
echo   même sans cette fenêtre et sans connexion.
echo   Ta partie de la version de développement n'est pas reprise : exporte-la dans
echo   Gestion › Sauvegarde, puis reprends-la dans l'application.
echo.
call npm run preview -- --open
goto fin

:tests
echo.
call npm test
pause
goto menu

:erreur
echo.
echo   Une erreur s'est produite : lis le message ci-dessus.
pause
exit /b 1

:fin
endlocal
