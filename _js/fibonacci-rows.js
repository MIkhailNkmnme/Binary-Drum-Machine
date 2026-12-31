// F4 = 3, F5 = 5. Одна двоичная запись на строку, без ведущих нулей.
function zzFibonacciRows(count){
  if(!Number.isSafeInteger(count)||count<1)throw Error('Введите целое число строк от 1.');
  let a=3n,b=5n;
  return Array.from({length:count},()=>{
    const word=a.toString(2);
    [a,b]=[b,a+b];
    return word;
  });
}
// Диапазон диктует принимающее поле. Настройка меняет только этот ввод.
function askFibonacciCount(max,initial=62){
  return new Promise(resolve=>{
    const dialog=document.createElement('dialog');
    dialog.style.cssText='color:#e1f4ff;background:#102331;border:1px solid #579ab3;padding:16px;max-width:95vw;font:14px system-ui';
    dialog.innerHTML='<form method="dialog" style="display:grid;gap:12px"><b>Фибоначчи · 11, 101, 1000…</b><label>Строк <input required type="number" step="1" min="1" style="width:90px"> <small></small></label><div style="display:flex;gap:8px"><button value="ok" class="gz-hx"><span>✓ Вставить</span></button><button value="cancel" formnovalidate class="gz-hx"><span>× Отмена</span></button></div></form>';
    const input=dialog.querySelector('input');
    input.max=max;input.value=Math.min(initial,max);
    dialog.querySelector('small').textContent='1…'+max;
    for(const b of dialog.querySelectorAll('button'))b.style.cssText='--c:#78dbf8;--gz-bg:#153448;--gz-n:9px;--gz-h:28px;position:relative;display:flex;width:105px;height:28px;color:#d9f6ff;background:#28556b;align-items:center;justify-content:center;font:13px system-ui;border:none;clip-path:polygon(9px 0,calc(100% - 9px) 0,100% 50%,calc(100% - 9px) 100%,9px 100%,0 50%)';
    dialog.onclose=()=>{
      const n=dialog.returnValue==='ok'?input.valueAsNumber:null;
      dialog.remove();resolve(n);
    };
    document.body.append(dialog);dialog.showModal();input.focus();input.select();
  });
}
