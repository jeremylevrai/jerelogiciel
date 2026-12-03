import './github-cms.mjs';
try{document.open();document.write(window.githubCMS.preview(decodeURIComponent(location.hash.slice(1))));document.close();}catch(error){document.getElementById('preview-status').textContent=error.message;}
