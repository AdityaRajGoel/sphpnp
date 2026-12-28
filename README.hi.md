<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="src/assets/brand/wordmark-inverse.svg">
  <img src="src/assets/brand/wordmark.svg" alt="Rajat Finance" height="56">
</picture>

**भारतीय स्टॉक रिसर्च: मुफ़्त, बिना लॉगिन। डेटा और शिक्षा, कभी टिप्स नहीं।**

[English](README.md) | [हिन्दी](README.hi.md)

[**लाइव साइट**](https://www.sphpnp.com) &nbsp;·&nbsp;
[बग की सूचना दें](https://github.com/AdityaRajGoel/sphpnp/issues/new?template=bug_report.yml) &nbsp;·&nbsp;
[गलत संख्या की सूचना दें](https://github.com/AdityaRajGoel/sphpnp/issues/new?template=data_error.yml) &nbsp;·&nbsp;
[सुविधा का अनुरोध करें](https://github.com/AdityaRajGoel/sphpnp/issues/new?template=feature_request.yml) &nbsp;·&nbsp;
[योगदान](CONTRIBUTING.md)

[![CI](https://github.com/AdityaRajGoel/sphpnp/actions/workflows/ci.yml/badge.svg)](https://github.com/AdityaRajGoel/sphpnp/actions/workflows/ci.yml)
[![License: AGPL v3](https://img.shields.io/badge/license-AGPL--3.0-blue.svg)](LICENSE)
[![Live site](https://img.shields.io/badge/live-www.sphpnp.com-0b5fff.svg)](https://www.sphpnp.com)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)
[![Stars](https://img.shields.io/github/stars/AdityaRajGoel/sphpnp?style=flat&logo=github)](https://github.com/AdityaRajGoel/sphpnp/stargazers)

<img src="docs/images/readme/demo.webp" alt="www.sphpnp.com का संक्षिप्त परिचय: होम पेज, एक स्टॉक पेज और स्क्रीनर" width="900">

</div>

यह [English README](README.md) के ऊपरी हिस्से का हिन्दी अनुवाद है। बाकी विवरण English README में पढ़ा जा सकता है।

<br>

<table>
  <tr>
    <td width="25%" valign="top"><img src="docs/images/readme/icon-free.svg" width="28" alt=""><br><b>मुफ़्त, बिना लॉगिन</b><br>कोई साइन-अप नहीं और कोई पेवॉल (paywall) नहीं। पेज खोलें और पढ़ें।</td>
    <td width="25%" valign="top"><img src="docs/images/readme/icon-sources.svg" width="28" alt=""><br><b>आधिकारिक स्रोत</b><br>डेटा NSE, BSE, MCX, RBI, MoSPI, SEBI और AMFI से लिया गया है।</td>
    <td width="25%" valign="top"><img src="docs/images/readme/icon-pages.svg" width="28" alt=""><br><b>9,300+ प्री-रेंडर पेज (prerendered pages)</b><br>पहली बार लोड होने पर असली HTML, जो लोगों और क्रॉलर दोनों के लिए पढ़ने योग्य है।</td>
    <td width="25%" valign="top"><img src="docs/images/readme/icon-open.svg" width="28" alt=""><br><b>ओपन सोर्स</b><br>AGPL कोड, CC BY 4.0 दस्तावेज़। इसे फोर्क करें और चलाएँ, बस आपका संस्करण भी खुला रहे।</td>
  </tr>
</table>

<p align="center">
  <a href="#परिचय">परिचय</a> ·
  <a href="#विशेषताएँ">विशेषताएँ</a> ·
  <a href="#शुरुआत-करें">शुरुआत करें</a> ·
  <a href="README.md">पूरा English README</a>
</p>

## परिचय

[www.sphpnp.com](https://www.sphpnp.com) **Rajat Finance** है, भारतीय निवेशकों के लिए एक मुफ़्त मार्केट रिसर्च (market research) साइट। इसमें NSE और BSE स्टॉक, IPO, F&O, करेंसी और कमोडिटी डेरिवेटिव्स, म्यूचुअल फंड, ETF, बॉन्ड, NPS, REIT और InvIT, FII/DII प्रवाह, बल्क और ब्लॉक डील्स, भारतीय अर्थव्यवस्था और विदेशी बाज़ार शामिल हैं। हर आंकड़े के साथ सरल भाषा में बताया गया है कि उसका मतलब क्या है।

Rajat Finance, **Shri Parasram Holdings Pvt. Ltd.** का प्राधिकृत व्यक्ति (Authorised Person, AP) है, जो SEBI में पंजीकृत स्टॉकब्रोकर (SEBI-registered stockbroker) है। विवरण के लिए [रेगुलेटरी और अनुपालन](README.md#regulatory-and-compliance) देखें।

> **यह सलाह नहीं है।** Rajat Finance, SEBI में पंजीकृत रिसर्च एनालिस्ट (Research Analyst) या निवेश सलाहकार (Investment Adviser) नहीं है। साइट पर केवल डेटा और शिक्षा दी जाती है: कोई खरीद या बिक्री की सिफ़ारिश (buy/sell calls) नहीं, कोई रेटिंग नहीं, और कोई कीमत लक्ष्य (price targets) नहीं। AI असिस्टेंट भी साइट के अपने डेटा से जवाब देता है, और वह भी निवेश सलाह (investment advice) नहीं है।

इस रिपॉज़िटरी में पूरा स्टैक है: React ऐप, Deno edge functions, डेटाबेस माइग्रेशन, और वे स्क्रिप्ट व cron jobs जो इसके पीछे मौजूद एकमात्र सर्वर को चलाते हैं।

## विशेषताएँ

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/images/readme/desktop-stock-page.webp" alt="Reliance Industries का स्टॉक पेज, जिसमें कीमत का इतिहास और मुख्य आंकड़े हैं"><br>
      <b>स्टॉक पेज</b><br>
      2,000+ NSE स्टॉक के लिए कीमत का इतिहास, 52-सप्ताह की स्थिति, समान श्रेणी की कंपनियाँ (peers), कंपनी फाइलिंग्स, खबरें और मुख्य मेट्रिक्स।
    </td>
    <td width="50%" valign="top">
      <img src="docs/images/readme/desktop-screener.webp" alt="फ़िल्टर वाला स्टॉक स्क्रीनर"><br>
      <b>स्क्रीनर</b><br>
      पूरे NSE यूनिवर्स को 60+ मेट्रिक्स पर फ़िल्टर करें, या अपना खुद का क्वेरी लिखें। CSV डाउनलोड भी शामिल है।
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/images/readme/desktop-ipo-tracker.webp" alt="GMP चेतावनी के साथ IPO ट्रैकर"><br>
      <b>IPO Central</b><br>
      तारीखें, प्राइस बैंड, सब्सक्रिप्शन और इश्यू का विवरण। ग्रे मार्केट प्रीमियम (grey market premium) केवल स्पष्ट चेतावनी के साथ दिखाया जाता है, कभी किसी अंतिम राय के रूप में नहीं।
    </td>
    <td width="50%" valign="top">
      <img src="docs/images/readme/desktop-currency-derivatives.webp" alt="करेंसी फ्यूचर्स और ऑप्शन पेज"><br>
      <b>डेरिवेटिव्स और मार्केट्स</b><br>
      F&amp;O, करेंसी डेरिवेटिव्स, अस्थिरता (volatility), डिलीवरी डेटा, 52-सप्ताह ट्रैकर, कमोडिटीज़ और वैश्विक मार्केट्स।
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/images/readme/desktop-bulk-block-investors.webp" alt="निवेशक के अनुसार बल्क और ब्लॉक डील्स"><br>
      <b>बल्क और ब्लॉक डील्स</b><br>
      NSE की दैनिक डील्स, साथ में हर निवेशक के लिए एक अलग पेज। FII/DII प्रवाह भी साथ में दिए गए हैं।
    </td>
    <td width="50%" valign="top">
      <img src="docs/images/readme/desktop-economy.webp" alt="CPI, IIP और दरों वाला अर्थव्यवस्था पेज"><br>
      <b>अर्थव्यवस्था</b><br>
      CPI, IIP, WPI, नीतिगत दरें और एक आर्थिक कैलेंडर, MoSPI, RBI और FBIL से।
    </td>
  </tr>
  <tr>
    <td colspan="2" valign="top">
      <img src="docs/images/readme/desktop-ask-ai.webp" alt="स्टॉक पेज पर खुला Ask AI पैनल" width="100%"><br>
      <b>Ask AI</b><br>
      हर पेज पर एक रिसर्च असिस्टेंट। यह साइट के डेटा से जवाब देता है, हाल की खबरों की सुर्खियाँ जोड़ सकता है, और कई मॉडल प्रोवाइडर पर फ़ॉलबैक करता है।
    </td>
  </tr>
</table>

साइट पर और भी है: म्यूचुअल फंड, ETF, बॉन्ड, NPS, REIT और InvIT के अपने-अपने पेज, विदेशी बाज़ार, हर कंपनी का कारोबार, ग्राहक, ऑर्डर और सौदे, हर डायरेक्टर का पेज, पूरी साइट की एक खोज (search), रिजल्ट्स कैलेंडर, निगरानी सूचियाँ (surveillance lists), सेक्टर और इंडेक्स पेज, एक शब्दावली (glossary) और लर्निंग सेंटर, SIP, lumpsum, SWP, CAGR, XIRR और टैक्स कैलकुलेटर, ब्रोकरेज और मार्जिन कैलकुलेटर, वॉचलिस्ट और पोर्टफोलियो पेज, PWA इंस्टॉल, और हिन्दी अनुवाद।

### फ़ोन पर

<table>
  <tr>
    <td><img src="docs/images/readme/phone-home.webp" alt="फ़ोन पर होम पेज" width="190"></td>
    <td><img src="docs/images/readme/phone-stock-page.webp" alt="फ़ोन पर स्टॉक पेज" width="190"></td>
    <td><img src="docs/images/readme/phone-screener.webp" alt="फ़ोन पर स्क्रीनर" width="190"></td>
    <td><img src="docs/images/readme/phone-bulk-block-deals.webp" alt="फ़ोन पर बल्क और ब्लॉक डील्स" width="190"></td>
  </tr>
</table>

## शुरुआत करें

इसके लिए **Node.js 22+** ज़रूरी है।

```sh
git clone https://github.com/AdityaRajGoel/sphpnp
cd sphpnp
npm install
npm run dev             # http://localhost:8080
```

बस इतना ही: पेज पब्लिक API से असली डेटा दिखाते हैं, किसी अकाउंट या key की ज़रूरत नहीं।

पर्यावरण चर (environment variables), स्क्रिप्ट्स, टेस्टिंग और होस्टिंग का पूरा विवरण [English README](README.md#getting-started) में है। कोड, कमांड और फ़ाइलों के नाम English में ही रखे गए हैं।
