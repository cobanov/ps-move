// Capture a single PS3 Eye (1415:2000) only. BGR frames stay in an anonymous pipe.
#include <atomic>
#include <cstdio>
#include <cstdlib>
#include <thread>
#include <vector>
#ifdef _WIN32
#include <fcntl.h>
#include <io.h>
#else
#include <unistd.h>
#endif
#include "ps3eye.h"
static std::atomic<int> exposure{20};
static std::atomic<bool> done{false};
int main(){
    using Eye=ps3eye::PS3EYECam;
#ifdef _WIN32
    if(_isatty(_fileno(stdout))) return 1;
    _setmode(_fileno(stdout),_O_BINARY);
#else
    if(isatty(fileno(stdout))) return 1;
#endif
    const auto list=Eye::getDevices();
    if(list.size()!=1)return 2;
    auto eye=list.front();
    if(!eye->init(640,480,60,Eye::EOutputFormat::BGR))return 3;
    std::vector<uint8_t> pixels(640*480*3);
    eye->start();
    eye->setAutogain(false);
    eye->setAutoWhiteBalance(false);
    eye->setGain(8);
    eye->setFlip(false,false);
    std::thread([]{
        char line[32];
        while(fgets(line,sizeof line,stdin)){
            int v=std::atoi(line);
            if(v<1)break;
            if(v<=180)exposure=v;
        }
        done=true;
    }).detach();
    int applied=-1;
    while(!done){
        const int v=exposure.load();
        if(applied!=v){eye->setExposure(static_cast<unsigned char>(v));applied=v;}
        eye->getFrame(pixels.data());
        if(std::fwrite(pixels.data(),1,pixels.size(),stdout)!=pixels.size() || std::fflush(stdout)) break;
    }
    eye->stop();
    return 0;
}
