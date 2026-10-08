from pathlib import Path
import tempfile, zipfile, subprocess

packages = ['nrf52833', 'nrf52833_qdaa', 'nrf52840', 'nrf54lm20a', 'nrf54lm20a_csp61', 'nrf54lm20a_csp98']
modes = ['direct-high', 'direct-low', 'hc595-high', 'hc595-low', 'ec']
root = Path(tempfile.mkdtemp(prefix='zorokb-artifacts-'))
for package in packages:
    for mode in modes:
        archive = Path(tempfile.gettempdir()) / f'zorokb-{package}-{mode}.zip'
        destination = root / archive.stem
        with zipfile.ZipFile(archive) as files:
            assert files.testzip() is None
            files.extractall(destination)
        headers = destination / 'headers'
        headers.mkdir()
        (headers / 'quantum.h').write_text('#pragma once\n#include <stdint.h>\n#include "config.h"\n#define PROGMEM\n#define KC_A 4\n#define KC_NO 0\n')
        keyboard = destination / 'keyboard/Board123'
        subprocess.run(['clang', '-fsyntax-only', '-I' + str(keyboard), '-I' + str(headers), str(keyboard / 'keymap.c')], check=True, capture_output=True)
        if package == 'nrf54lm20a' and mode == 'hc595-high':
            original = destination / 'drivers/matrix/keyboard_matrix.c'
            original.parent.mkdir(parents=True)
            original.write_text('int original_matrix;\n')
            cmake = (keyboard / 'keyboard.cmake').read_text().split('# Replace the matrix source')[1]
            (keyboard / 'matrix-harness.cmake').write_text('# Replace the matrix source' + cmake)
            (destination / 'CMakeLists.txt').write_text('''cmake_minimum_required(VERSION 3.20)
project(MatrixSourceHarness C)
add_library(app OBJECT "${CMAKE_CURRENT_SOURCE_DIR}/drivers/matrix/keyboard_matrix.c")
include(keyboard/Board123/matrix-harness.cmake)
function(check_matrix_sources)
  get_target_property(result app SOURCES)
  foreach(source IN LISTS result)
    if(source MATCHES "/drivers/matrix/keyboard_matrix[.]c$")
      message(FATAL_ERROR "Original matrix was not replaced")
    endif()
  endforeach()
  if(NOT "${ZOROKB_GENERATED_MATRIX}" IN_LIST result)
    message(FATAL_ERROR "Generated matrix was not added")
  endif()
endfunction()
cmake_language(DEFER CALL check_matrix_sources)
''')
            result = subprocess.run(['cmake', '-S', str(destination), '-B', str(destination / 'build')], capture_output=True, text=True)
            assert result.returncode == 0, result.stdout + result.stderr
print('30 ZIP archives: CRC, generated keymap C syntax and CMake matrix replacement pass')
