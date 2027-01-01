#include "vqf.hpp"
#include <new>

extern "C" {
VQF* filter_create() noexcept {
    VQFParams p;
    p.tauAcc = 1.5;
    p.biasClip = 6;
    p.biasSigmaInit = 2;
    p.restThGyr = 5.5;
    p.restThAcc = 0.18;
    p.restMinT = 1.25;
    p.restFilterTau = 0.35;
    p.restBiasEstEnabled = false;
    return new (std::nothrow) VQF(p, 1.0 / 176);
}
void filter_drop(VQF* f) { delete f; }
void filter_update(VQF* f, const double* g, const double* a) { f->update(g, a); }
void filter_get(VQF* f, double* q) { f->getQuat6D(q); }
void filter_bias(VQF* f, double* b) { f->getBiasEstimate(b); }
void filter_seed(VQF* f, double* b) { f->setBiasEstimate(b, 0.12 * 3.141592653589793 / 180.); }
void filter_rest(VQF* f, bool enabled) { f->setRestBiasEstEnabled(enabled); }
}
