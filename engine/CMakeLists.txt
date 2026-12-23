cmake_minimum_required(VERSION 3.25)
project(a2g-engine CXX)

# Phase 0 brings the JUCE + Tracktion Engine wiring.
# The engine builds as a standalone process; the shell supervises it.
set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
