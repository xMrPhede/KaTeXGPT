// 45 -> "45s", 750 -> "12m", 5040 -> "1h 24m"
const formatTimeSaved = (seconds) => {
  if (seconds < 60) return `${seconds}s`;
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return [hours && `${hours}h`, minutes && `${minutes}m`]
    .filter(Boolean)
    .join(' ');
};

const showStats = () => {
  chrome.storage.local.get(
    { totalCopies: 0, totalTimeSavedSeconds: 0 },
    ({ totalCopies, totalTimeSavedSeconds }) => {
      document.getElementById('stat-equations').textContent =
        totalCopies.toLocaleString('en-US');
      document.getElementById('stat-time').textContent =
        formatTimeSaved(totalTimeSavedSeconds);
    }
  );
};

document.addEventListener('DOMContentLoaded', () => {
  showStats();
  chrome.storage.onChanged.addListener(showStats);
  document.getElementById('rate-link').href = KGPT_STORE_CONFIG.reviewUrl;

  const versionEl = document.getElementById('version');
  if (versionEl && chrome.runtime?.getManifest) {
    versionEl.textContent = `v${chrome.runtime.getManifest().version}`;
  }

  const mathmlRadio = document.getElementById('mathml');
  const latexRadio = document.getElementById('latex');
  const latexOptions = document.getElementById('latex-options');
  const delimiterRadios = document.getElementsByName('delimiter');

  // Update UI visibility
  const updateVisibility = () => {
    latexOptions.style.display = latexRadio.checked ? 'block' : 'none';
  };

  // Load saved setting
  chrome.storage.local.get(['outputFormat', 'latexDelimiter'], (result) => {
    // Set output format
    if (result.outputFormat === 'latex') {
      latexRadio.checked = true;
    } else {
      mathmlRadio.checked = true;
    }

    // Set delimiter
    if (result.latexDelimiter) {
      for (const radio of delimiterRadios) {
        if (radio.value === result.latexDelimiter) {
          radio.checked = true;
          break;
        }
      }
    }

    updateVisibility();
  });

  // Save setting on change
  const saveSetting = () => {
    const format = latexRadio.checked ? 'latex' : 'mathml';
    let delimiter = 'dollar';
    
    for (const radio of delimiterRadios) {
      if (radio.checked) {
        delimiter = radio.value;
        break;
      }
    }

    chrome.storage.local.set({ 
      outputFormat: format,
      latexDelimiter: delimiter
    }, () => {
      console.log('Settings saved:', { format, delimiter });
    });
    
    updateVisibility();
  };

  mathmlRadio.addEventListener('change', saveSetting);
  latexRadio.addEventListener('change', saveSetting);
  
  for (const radio of delimiterRadios) {
    radio.addEventListener('change', saveSetting);
  }
});
