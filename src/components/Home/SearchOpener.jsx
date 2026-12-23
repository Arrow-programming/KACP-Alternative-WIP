/**
 * Search toggle. Not currently imported anywhere.
 * @module components/Home/SearchOpener
 */
/**
 * @param {Object} props `isToggled` and `setToggled`.
 * @function SearchOpener
 * @memberof module:components/Home/SearchOpener~
 */
const SearchOpener = ({isToggled, setToggled}) => {
    /**
     * Flips the toggle state.
     * @function onToggle
     * @memberof module:components/Home/SearchOpener~
     */
    function onToggle() {
        setToggled(!isToggled);
        const filterSearch = document.querySelectorAll(".filter-search")[0];
        if (!!filterSearch) {
            console.log(isToggled)
            setToggled(!isToggled);
            //filterSearch.style.display = isToggled ? 'flex' : 'none'
        }
    }
    const symbol = isToggled ? "zoom_out" : "zoom_in"
    return (
        <button 
            onClick={onToggle}
            className="search-button material-symbols-outlined"
        >
            {symbol}
        </button>
    );
}
export default SearchOpener