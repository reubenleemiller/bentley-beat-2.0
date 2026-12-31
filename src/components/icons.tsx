import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { config } from "@fortawesome/fontawesome-svg-core";
import {
  faArrowRight, faBell, faBold, faBookmark, faChartLine, faCheck, faClock,
  faCompress, faDownload, faExpand, faFile, faGear, faHeading, faHouse,
  faImage, faItalic, faLink, faListOl, faListUl, faMagnifyingGlass, faPlus,
  faPaperPlane, faThumbtack, faQuoteLeft, faRectangleList, faRightFromBracket,
  faStrikethrough, faTableCellsLarge, faUnderline, faUser, faXmark, faBars,
  faEllipsis, faBoxArchive, faComment, faSquareRootVariable, faLayerGroup, faSpinner, faFloppyDisk,
  faRotateLeft, faRotateRight, faChevronDown, faCode, faTable, faHighlighter,
  faUserShield, faSliders
} from "@fortawesome/free-solid-svg-icons";

type IconProps = { name: string; size?: number; stroke?: number };

config.autoAddCss = false;

const icons = {
  home: faHouse, boards: faTableCellsLarge, bell: faBell, bookmark: faBookmark,
  archive: faBoxArchive, settings: faGear, admin: faUserShield, preferences: faSliders, search: faMagnifyingGlass,
  plus: faPlus, more: faEllipsis, arrow: faArrowRight, menu: faBars,
  close: faXmark, pin: faThumbtack, message: faComment, chart: faChartLine,
  clock: faClock, user: faUser, send: faPaperPlane, check: faCheck,
  link: faLink, image: faImage, file: faFile, download: faDownload,
  expand: faExpand, compress: faCompress, bold: faBold, italic: faItalic,
  underline: faUnderline, strike: faStrikethrough, heading: faHeading,
  bullets: faListUl, numbers: faListOl, quote: faQuoteLeft,
  formula: faSquareRootVariable, brand: faLayerGroup, list: faRectangleList,
  signout: faRightFromBracket, spinner: faSpinner, save: faFloppyDisk,
  undo: faRotateLeft, redo: faRotateRight, chevronDown: faChevronDown,
  code: faCode, table: faTable, highlight: faHighlighter
};

export function Icon({ name, size = 16 }: IconProps) {
  const icon = icons[name as keyof typeof icons] || faComment;
  return <FontAwesomeIcon icon={icon} aria-hidden="true" style={{ width: size, height: size, flexShrink: 0 }} />;
}

export function Spinner() {
  return <span className="button-spinner" aria-label="Loading" />;
}
