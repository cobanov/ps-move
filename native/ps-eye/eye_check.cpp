// PS3 Eye only. No frame output or disk writes.
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <algorithm>
#include <thread>
#include <vector>
#include "ps3eye.h"
int main(int argc,char** argv){
    using namespace std::chrono;
    using Cam=ps3eye::PS3EYECam;
    std::setvbuf(stdout,nullptr,_IONBF,0);
    std::thread([]{std::this_thread::sleep_for(seconds(12));std::puts("Timeout waiting for PS Eye.");std::_Exit(4);}).detach();
    int fps=argc>1?std::atoi(argv[1]):60;
    if(fps!=60 && fps!=30) return 1;
    auto list=Cam::getDevices();
    std::printf("PS Eye devices: %zu\n",list.size());
    if(list.size()!=1)return 2;
    auto cam=list[0];
    if(!cam->init(640,480,fps,Cam::EOutputFormat::BGR)){std::puts("Initialisation failed");return 3;}
    std::printf("Configured: %u x %u @ %u\n",cam->getWidth(),cam->getHeight(),cam->getFrameRate());
    std::vector<unsigned char> frame(cam->getRowBytes()*cam->getHeight()),last(frame.size());
    cam->start();
    for(int i=0;i<8;++i)cam->getFrame(last.data());
    int changed=0, varied=0;
    auto start=steady_clock::now();
    const int n=fps*3;
    for(int i=0;i<n;++i){
        cam->getFrame(frame.data());
        if(last!=frame)++changed;
        auto range=std::minmax_element(frame.begin(),frame.end());
        if(*range.first!=*range.second)++varied;
        frame.swap(last);
    }
    double elapsed=duration<double>(steady_clock::now()-start).count();
    std::printf("Frames: %d, changed: %d, nonuniform: %d, seconds: %.3f, measured fps: %.2f\n",n,changed,varied,elapsed,n/elapsed);
    cam->stop();
    return changed&&varied?0:5;
}
