cmake_minimum_required(VERSION 3.21)
project(FormStudioQtCorpus LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_AUTOMOC OFF)

find_package(Qt6 REQUIRED COMPONENTS Core Gui)

add_executable(formstudio-qt-corpus main.cpp)
target_link_libraries(formstudio-qt-corpus PRIVATE Qt6::Core Qt6::Gui)
