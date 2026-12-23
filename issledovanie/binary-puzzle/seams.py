"""Experiment 02, frame -2153. Run with the ternary 1023² field from puzzle.c."""
import csv
import json
from itertools import product
from pathlib import Path
import sys
import numpy as np

W = 1023
source = np.fromfile(sys.argv[1], dtype=np.uint8).reshape(W,W)
# Coordinates relative to the top left of the original lattice (411,164).
start = np.array([[367,326],[426,246],[309,236],[367,180]])
pieces = [source[i//2::2,i%2::2] for i in range(4)]

def edges(piece, xy):
    y,x = np.nonzero(piece)
    x += xy[0]
    y += xy[1]
    return (x+y).min(), (x+y).max(), (x-y).min(), (x-y).max()

def candidates():
    (a1,_,_,d1),(a2,_,c2,_),(_,b3,_,d3),(_,b4,c4,_) = map(edges,pieces,start)
    pairs = [(a1,a2),(b3,b4),(c2,c4),(d1,d3)]
    print('inner edges',pairs)
    # Enumerate the nearest alternatives of each parity, including both ties.
    for a,b,c,d in product(*(range((l+r)//2-1,(l+r)//2+3) for l,r in pairs)):
        uv = np.array([[a-a1,d-d1],[a-a2,c-c2],[b-b3,d-d3],[b-b4,c-c4]])
        twice = uv @ [[1,1],[1,-1]]
        if (twice%2).any(): continue
        moves = twice//2
        yield int((moves*moves).sum()), (a,b,c,d), start+moves

def field(xys):
    layers = np.zeros((5,W,W),dtype=np.uint8)
    layers[0] = source
    for layer,piece,(x,y) in zip(layers[1:],pieces,xys):
        h,w = piece.shape
        layer[y:y+h,x:x+w] = piece
    return layers

def compare(name,xys,writer):
    layers = field(xys)
    common = (layers>0).all(0)
    print(name,'positions',xys.tolist(),'common',common.sum(),'outside source',
          np.count_nonzero((layers[1:]!=0)&(source==0)))
    for original,omit in product([1,0],range(5)):
        ids = [i for i in range(1-original,5) if i!=omit or i==0]
        actual = (layers[ids]>0).all(0)
        # Same fixed domain for all truth tables, even if omitting a piece enlarges it.
        values = layers[ids][:,common] - 1
        for invert in product([0,1], repeat=4):
            if omit and invert[omit-1]: continue
            mask = np.array((0,*invert),np.uint8)[ids,None]
            bits = values ^ mask
            inverted = ''.join(str(i+1) for i,b in enumerate(invert) if b) or '-'
            counts = [int(op.reduce(bits,axis=0).sum()) for op in [np.bitwise_and,np.bitwise_xor]]
            writer.writerow([name,original,omit,inverted,common.sum(),actual.sum(),
                             np.count_nonzero(actual!=common),*counts])
            if original and omit in (0,2) and sum(invert)<=1:
                print('omit',omit,'invert',inverted,'changed cells',np.count_nonzero(common!=actual),'AND XOR',counts)

solutions = sorted(candidates(),key=lambda c:c[:2])
data = Path(__file__).with_name('data')
layouts = [start.tolist()]
with (data/'seams.csv').open('w',newline='') as out:
    writer = csv.writer(out,lineterminator='\n')
    writer.writerow(['layout','original','omit','invert','base_cells','common_cells','changed_mask','and_ones','xor_ones'])
    compare('manual',start,writer)
    for i,(cost,bounds,xys) in enumerate(solutions,1):
        if cost!=solutions[0][0]: break
        print('sum squares',cost,'bounds',bounds,'moves',(xys-start).tolist())
        compare('auto'+str(i),xys,writer)

        layouts.append(xys.tolist())

(data/'seams.json').write_text(json.dumps(layouts)+'\n')
# Store both occupancy and value, four cells to a byte, first cell in the low bits.
bits = np.pad(source.ravel(),(0,(-source.size)%4)).reshape(-1,4)
np.bitwise_or.reduce(bits << np.arange(0,8,2,dtype=np.uint8),axis=1).tofile(data/'seams.bin')
