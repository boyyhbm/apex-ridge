// Windows diagnostic companion. Read-only DirectInput inventory and torque
// preview from local APEX telemetry. No driver writes, no exclusive access.
#define WIN32_LEAN_AND_MEAN
#define DIRECTINPUT_VERSION 0x0800
#include <windows.h>
#include <dinput.h>
#include <algorithm>
#include <chrono>
#include <cmath>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <stdexcept>
#include <thread>
#include <vector>

struct Device {
    int actuators = 0;
    bool constant = false;
};
BOOL CALLBACK effect(const DIEFFECTINFOW* info, void* context) {
    if (IsEqualGUID(info->guid, GUID_ConstantForce))
        static_cast<Device*>(context)->constant = true;
    return DIENUM_CONTINUE;
}
BOOL CALLBACK axis(const DIDEVICEOBJECTINSTANCEW* object, void* context) {
    if (object->dwFlags & DIDOI_FFACTUATOR) ++static_cast<Device*>(context)->actuators;
    return DIENUM_CONTINUE;
}
BOOL CALLBACK inspect(const DIDEVICEINSTANCEW* instance, void* context) {
    auto di = static_cast<IDirectInput8W*>(context);
    IDirectInputDevice8W* input = nullptr;
    std::wcout << L"\n" << instance->tszProductName << L"\n";
    if (FAILED(di->CreateDevice(instance->guidInstance, &input, nullptr))) {
        std::wcout << L"Cannot inspect device.\n";
        return DIENUM_CONTINUE;
    }
    Device d;
    DIDEVCAPS caps{};
    caps.dwSize = sizeof(caps);
    const bool known = SUCCEEDED(input->GetCapabilities(&caps));
    const auto axes = input->EnumObjects(axis, &d, DIDFT_AXIS);
    const auto effects = input->EnumEffects(effect, &d, DIEFT_CONSTANTFORCE);
    std::wcout << L"Axes: " << (known ? int(caps.dwAxes) : -1)
               << L"  buttons: " << (known ? int(caps.dwButtons) : -1)
               << L"  FF capability: " << (known ? int(!!(caps.dwFlags & DIDC_FORCEFEEDBACK)) : -1)
               << L"  actuator axes: " << (SUCCEEDED(axes) ? d.actuators : -1)
               << L"  constant force effect: " << (SUCCEEDED(effects) ? int(d.constant) : -1) << L"\n";
    input->Release();
    return DIENUM_CONTINUE;
}
std::vector<std::string> split(const std::string& line) {
    std::istringstream s(line);
    std::vector<std::string> out;
    std::string value;
    while (std::getline(s,value,',')) out.push_back(value);
    return out;
}
void preview(const wchar_t* path) {
    std::ifstream file(path);
    std::string line;
    if (!std::getline(file,line)) throw std::runtime_error("Missing telemetry CSV");
    auto fields = split(line);
    auto column = [&](const std::string& k) {
        auto i = std::find(fields.begin(), fields.end(), k);
        if (i == fields.end()) throw std::runtime_error("Export a 1.2+ session with telemetry enabled");
        return size_t(i - fields.begin());
    };
    const auto signal = column("torqueEstimateNm"), dev = column("device");
    const auto time = column("time_s"), speed = column("speed_kmh");
    int n = 0;
    while (std::getline(file,line) && n++ < 36000) {
        const auto row = split(line);
        double value = std::stod(row.at(signal));
        if (!std::isfinite(value)) throw std::runtime_error("Bad sample");
        if (GetAsyncKeyState(VK_ESCAPE) & 0x8000) break;
        std::wcout << std::fixed << std::setprecision(2)
                   << L"\r" << std::stod(row.at(time)) << L"s   " << std::stod(row.at(speed))
                   << L" km/h   estimated " << value << L" Nm   "
                   << (row.at(dev) == "3" ? L"wheel " : L"other ") << L"    " << std::flush;
        std::this_thread::sleep_for(std::chrono::milliseconds(100));
    }
    std::wcout << L"\nEnd of preview. Motor output disabled.\n";
}
int wmain(int argc, wchar_t** argv) {
    std::wcout << L"APEX RIDGE   /   HARDWARE_VALIDATION_REQUIRED\n"
                  L"Read-only. No forces will be applied. Unknown values show -1.\n";
    const bool ci = argc == 2 && std::wstring(argv[1]) == L"--test";
    IDirectInput8W* di = nullptr;
    if (SUCCEEDED(DirectInput8Create(GetModuleHandleW(nullptr), DIRECTINPUT_VERSION,
                     IID_IDirectInput8W, reinterpret_cast<void**>(&di), nullptr))) {
        di->EnumDevices(DI8DEVCLASS_GAMECTRL,inspect,di,DIEDFL_ATTACHEDONLY);
        di->Release();
    } else std::wcout << L"DirectInput unavailable.\n";
    try {
        if (ci) preview(L"probe.csv");
        else if (argc == 2) preview(argv[1]);
        else std::wcout << L"Drop a local APEX drive CSV on the executable to preview torque. Esc stops playback.\n";
    } catch (const std::exception& e) {
        std::cerr << e.what() << "\n";
        return 2;
    }
    if (!ci) {
        std::wcout << L"Press Enter to close.\n";
        std::wcin.get();
    }
    return 0;
}
